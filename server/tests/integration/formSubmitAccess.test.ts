import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { prisma } from 'config/database.config';
import { generateTokens } from 'util/token.util';
import { errorHandler } from 'middleware/error.middleware';
import chainlists from 'modules/chainlists/chainlists.routes';
import pipelines from 'modules/pipelines/pipelines.routes';
import {
    addBlueprintStep,
    invalidateBlueprint,
    modifyBlueprintStep,
    removeBlueprintStep,
} from 'modules/pipelines/blueprints/blueprints.service';
import { invalidateProject, updateProject } from 'modules/pipelines/projects/projects.service';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { createScope, createEmployee, createBlueprint, createProject, formRecords, rowFormData } from '../fixtures';
import fs from 'node:fs/promises';
import nodePath from 'node:path';
import { resolveChainlistFile } from 'util/storage.util';

let scope = createScope();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'form-submit-access-test-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'form-submit-access-test-refresh');
    const app = express();
    app.use((req, _res, next) => {
        req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
        next();
    });
    app.use(express.json());
    app.use('/chainlists', chainlists);
    app.use('/pipelines', pipelines);
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
});

afterEach(async () => {
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.pipelineProjectDoer.deleteMany({ where: { project_id: { in: scope.projectIds } } });
    await scope.cleanup();
    scope = createScope();
});

const signin = async (label: string, status?: 'READ' | 'WRITE') => {
    const employee = await createEmployee(scope, label);
    if (status)
        await prisma.employeePermission.create({ data: { employee_id: employee.id, name: 'CHAINLISTS', status } });
    const { access_token } = await generateTokens('form-submit-access-test', { id: employee.id });
    const csrf = 'form-submit-access-csrf';
    const call = (method: string, path: string, body?: unknown, password?: string) =>
        fetch(`${baseUrl}${path.startsWith('/pipelines/') ? path : `/chainlists${path}`}`, {
            method,
            headers: {
                cookie: `access=${access_token}; csrf=${csrf}`,
                'x-csrf-token': csrf,
                ...(password ? { 'x-form-password': password } : {}),
                ...(body ? { 'content-type': 'application/json' } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
        });
    return { employee, call };
};

const projectFor = async (label: string, doerId: string, internal = true) => {
    const blueprint = await createBlueprint(scope, label, [{}], doerId);
    const project = await createProject(scope, blueprint.id, label);
    await prisma.pipelineBlueprint.update({
        where: { id: blueprint.id },
        data: { form: [{ label: 'Name', type: 'text', min: 1, max: 50, required: true }] },
    });
    await prisma.pipelineProject.update({ where: { id: project.id }, data: { start_number: null } });
    await upsertProjectFormSetting(project.id, blueprint.id, {
        setting_internal_form_enabled: internal,
        setting_external_form_enabled: false,
    });
    return { blueprintId: blueprint.id, projectId: project.id };
};

const submitForm = (
    user: Awaited<ReturnType<typeof signin>>,
    projectId: string,
    blueprintId: string,
    password?: string,
) =>
    user.call(
        'POST',
        `/projects/${projectId}/blueprints/${blueprintId}/timeline/form/create`,
        {
            items: [{ label: 'Name', data: 'one' }],
        },
        password,
    );

const rowCount = (projectId: string) => prisma.chainlistRow.count({ where: { project_id: projectId } });

describe('form response settings', () => {
    it.each([
        [false, false],
        [false, true],
        [true, false],
        [true, true],
    ])('gates the in-app and public form separately (internal: %s, external: %s)', async (internal, external) => {
        const user = await signin('employee without Chainlists access');
        const doer = await createEmployee(scope, 'form step doer');
        const { blueprintId, projectId } = await projectFor('response settings', doer.id, internal);
        await upsertProjectFormSetting(projectId, blueprintId, {
            setting_internal_form_enabled: internal,
            setting_external_form_enabled: external,
        });

        const path = `/projects/${projectId}/blueprints/${blueprintId}`;
        const dialog = await user.call('GET', `${path}/timeline/form/show`);
        expect(dialog.status).toBe(internal ? 200 : 403);
        expect((await submitForm(user, projectId, blueprintId)).status).toBe(internal ? 201 : 403);

        const page = await user.call('GET', `${path}/form/show`);
        expect(await page.json()).toMatchObject({
            data: {
                setting_external_form_enabled: external,
                form: external ? [{ label: 'Name', type: 'text' }] : [],
            },
        });
        const publicResponse = await user.call('POST', `${path}/form/create`, [{ label: 'Name', data: 'one' }]);
        expect(publicResponse.status).toBe(external ? 201 : 403);
    });
});

it('edits form settings in Pipelines and syncs both submission paths', async () => {
    const writer = await signin('form settings writer', 'WRITE');
    const { projectId, blueprintId } = await projectFor('form settings route', writer.employee.id);
    await Promise.all([invalidateBlueprint(), invalidateProject()]);
    const settings = { setting_internal_form_enabled: false, setting_external_form_enabled: true };
    const chainlistPath = `/projects/${projectId}/blueprints/${blueprintId}/form`;
    const projectPath = `/pipelines/projects/${projectId}`;
    const target = `${projectPath}/blueprint/${blueprintId}/form/setting`;

    expect((await writer.call('PUT', `${chainlistPath}/setting`, settings)).status).toBe(404);
    expect((await writer.call('GET', `${projectPath}/form/settings`)).status).toBe(403);
    expect((await writer.call('PUT', target, settings)).status).toBe(403);
    const reader = await signin('pipelines read-only doer', 'READ');
    await prisma.employeePermission.create({
        data: { name: 'PIPELINES', status: 'READ', employee_id: reader.employee.id },
    });
    const step = await prisma.pipelineBlueprintStep.findFirstOrThrow({ where: { blueprint_id: blueprintId } });
    await prisma.pipelineBlueprintStepDoer.create({ data: { step_id: step.id, doer_id: reader.employee.id } });
    expect((await reader.call('GET', `${projectPath}/form/settings`)).status).toBe(403);
    expect((await reader.call('PUT', `${projectPath}/modify`, { name: 'Renamed project' })).status).toBe(403);
    expect((await reader.call('PUT', target, settings)).status).toBe(403);

    const manager = await signin('pipelines form manager');
    await prisma.employeePermission.create({
        data: { name: 'PIPELINES', status: 'WRITE', employee_id: manager.employee.id },
    });
    expect((await manager.call('GET', `${projectPath}/form/settings`)).status).toBe(404);
    expect(await (await manager.call('GET', '/pipelines/projects/list')).json()).toMatchObject({
        data: {
            projects: expect.arrayContaining([
                expect.objectContaining({
                    id: projectId,
                    forms: [
                        expect.objectContaining({
                            blueprint_id: blueprintId,
                            setting: expect.objectContaining({
                                setting_internal_form_enabled: true,
                                password_required: false,
                            }),
                        }),
                    ],
                }),
            ]),
        },
    });
    expect((await manager.call('PUT', target, settings)).status).toBe(200);
    expect(await (await writer.call('GET', `${chainlistPath}/show`)).json()).toMatchObject({
        data: { setting_external_form_enabled: true },
    });
    expect((await submitForm(writer, projectId, blueprintId)).status).toBe(403);
});

it('lists and searches mobile forms for writers and for readers assigned to the project family', async () => {
    const readerDoer = await signin('mobile reader doer', 'READ');
    const reader = await signin('mobile reader', 'READ');
    const writerDoer = await signin('mobile writer doer', 'WRITE');
    const writer = await signin('mobile writer', 'WRITE');
    const { projectId, blueprintId } = await projectFor('Mobile Dockyard', readerDoer.employee.id);
    const step = await prisma.pipelineBlueprintStep.findFirstOrThrow({ where: { blueprint_id: blueprintId } });
    await prisma.pipelineBlueprintStepDoer.create({
        data: { step_id: step.id, doer_id: writerDoer.employee.id },
    });
    await Promise.all([invalidateBlueprint(), invalidateProject()]);
    const card = expect.objectContaining({
        project_id: projectId,
        blueprint: expect.objectContaining({ id: blueprintId }),
    });
    for (const user of [readerDoer, writerDoer, writer]) {
        const list = await user.call('GET', '/forms/list');
        expect(list.status).toBe(200);
        expect(await list.json()).toMatchObject({ data: { items: expect.arrayContaining([card]) } });
        const query = new URLSearchParams({ q: '"mobile dockyard" engineering' });
        const search = await user.call('GET', `/forms/search?${query}`);
        expect(await search.json()).toMatchObject({ data: { items: expect.arrayContaining([card]) } });
        expect((await submitForm(user, projectId, blueprintId)).status).toBe(201);
    }
    expect(await (await reader.call('GET', '/forms/list')).json()).not.toMatchObject({
        data: { items: expect.arrayContaining([card]) },
    });
    const phrase = new URLSearchParams({ q: '"dockyard mobile"' });
    expect(await (await writer.call('GET', `/forms/search?${phrase}`)).json()).toMatchObject({ data: { items: [] } });
    const workspaceTask = expect.objectContaining({ project_id: projectId });
    const timelineProject = expect.objectContaining({ id: projectId });
    const warmSearch = new URLSearchParams({ q: 'mobile dockyard' });
    const result = async (user: typeof writer, path: string) => (await user.call('GET', path)).json();
    const formResults = { data: { items: expect.arrayContaining([card]) } };
    const workspaceResults = { data: { tasks: expect.arrayContaining([workspaceTask]) } };
    const timelineResults = { data: { projects: expect.arrayContaining([timelineProject]) } };
    expect(await result(readerDoer, '/workspace/list')).toMatchObject(workspaceResults);
    expect(await result(writer, `/forms/search?${warmSearch}`)).toMatchObject(formResults);
    expect(await result(writer, '/timeline/options')).toMatchObject(timelineResults);
    expect((await writer.call('GET', `/timeline/projects/${projectId}/list`)).status).toBe(200);

    await updateProject(projectId, {
        name: 'Mobile Dockyard',
        doer_mode: 'BLACKLIST',
        doer_ids: [readerDoer.employee.id, writer.employee.id],
    });
    for (const user of [readerDoer, writer]) {
        expect(await result(user, '/forms/list')).not.toMatchObject(formResults);
        expect(await result(user, `/forms/search?${warmSearch}`)).not.toMatchObject(formResults);
        expect(await result(user, '/timeline/options')).not.toMatchObject(timelineResults);
        expect((await user.call('GET', `/timeline/projects/${projectId}/list`)).status).toBe(403);
    }
    expect(await result(readerDoer, '/workspace/list')).not.toMatchObject(workspaceResults);
    expect(await result(writerDoer, `/forms/search?${warmSearch}`)).toMatchObject(formResults);

    await updateProject(projectId, {
        name: 'Mobile Dockyard',
        doer_mode: 'WHITELIST',
        doer_ids: [readerDoer.employee.id, writer.employee.id],
    });
    expect(await result(readerDoer, '/workspace/list')).toMatchObject(workspaceResults);
    expect(await result(readerDoer, '/timeline/options')).toMatchObject(timelineResults);
    expect(await result(writer, `/forms/search?${warmSearch}`)).toMatchObject(formResults);
    expect(await result(writerDoer, `/forms/search?${warmSearch}`)).not.toMatchObject(formResults);
});

it('shows independent linked forms under their project in the mobile list and settings', async () => {
    const doer = await signin('linked forms doer', 'READ');
    const manager = await signin('linked forms manager');
    await prisma.employeePermission.create({
        data: { employee_id: manager.employee.id, name: 'PIPELINES', status: 'WRITE' },
    });
    const { projectId, blueprintId } = await projectFor('catalog root', doer.employee.id);
    const linked = await createBlueprint(scope, 'catalog linked', [{}], doer.employee.id);
    const link = {
        type: 'LINK',
        name: 'Independent form',
        link_blueprint_id: linked.id,
        setting_independent_form: true,
        setting_async_mode: false,
        color: null,
        formula_data: [],
    } as const;
    const added = await addBlueprintStep(blueprintId, link as never);
    expect(added.affectedProjects[0]?.forms.map(({ blueprint_id }) => blueprint_id)).toContain(linked.id);
    await Promise.all([invalidateBlueprint(), invalidateProject()]);
    expect(await (await doer.call('GET', '/forms/list')).json()).toMatchObject({
        data: {
            items: expect.arrayContaining([
                expect.objectContaining({
                    project_id: projectId,
                    blueprint: expect.objectContaining({ id: linked.id }),
                }),
            ]),
        },
    });
    expect(await (await manager.call('GET', '/pipelines/projects/list')).json()).toMatchObject({
        data: {
            projects: expect.arrayContaining([
                expect.objectContaining({
                    id: projectId,
                    forms: expect.arrayContaining([
                        expect.objectContaining({ blueprint_id: blueprintId }),
                        expect.objectContaining({ blueprint_id: linked.id }),
                    ]),
                }),
            ]),
        },
    });
    const shared = await modifyBlueprintStep(added.step.id, { ...link, setting_independent_form: false } as never);
    expect(shared.affectedProjects[0]?.forms.map(({ blueprint_id }) => blueprint_id)).toEqual([blueprintId]);
    const independent = await modifyBlueprintStep(added.step.id, link as never);
    expect(independent.affectedProjects[0]?.forms.map(({ blueprint_id }) => blueprint_id)).toContain(linked.id);
    const removed = await removeBlueprintStep(added.step.id);
    expect(removed?.affectedProjects[0]?.forms.map(({ blueprint_id }) => blueprint_id)).toEqual([blueprintId]);
    expect(await (await doer.call('GET', '/forms/list')).json()).not.toMatchObject({
        data: {
            items: expect.arrayContaining([
                expect.objectContaining({ blueprint: expect.objectContaining({ id: linked.id }) }),
            ]),
        },
    });
});

it('removes a form attachment through the blueprint URL and requires write access', async () => {
    const writer = await signin('form attachment writer', 'WRITE');
    const reader = await signin('form attachment reader', 'READ');
    const { projectId, blueprintId } = await projectFor('form attachment route', writer.employee.id);
    const filename = `${'9'.repeat(26)}.webp`;
    const path = `/projects/${projectId}/blueprints/${blueprintId}/types/photo/files/${filename}`;
    const row = await prisma.chainlistRow.create({
        data: {
            project_id: projectId,
            blueprint_id: blueprintId,
            serial_number: 1,
            records: formRecords([{ label: 'Photos', type: 'photos', data: [{ type: 'photo', name: filename }] }]),
        },
    });

    expect((await reader.call('DELETE', `${path}/remove`)).status).toBe(403);
    expect(
        (await writer.call('DELETE', `/projects/${projectId}/rows/${row.id}/uploads/photo/${filename}/remove`)).status,
    ).toBe(404);
    const response = await writer.call('DELETE', `${path}/remove`);
    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect((await writer.call('DELETE', `${path}/remove`)).status).toBe(204);
    expect(await rowFormData(row.id)).toEqual([]);
});

it('applies decimal settings to Timeline and public form submissions', async () => {
    const writer = await signin('decimal form writer', 'WRITE');
    const { blueprintId, projectId } = await projectFor('decimal form', writer.employee.id);
    const field = { label: 'Quantity', type: 'number', minLength: 1, maxLength: 5, min: -0.5, max: 2.75 };
    await prisma.pipelineBlueprint.update({
        where: { id: blueprintId },
        data: { form: [{ ...field, decimal: true }] },
    });
    await upsertProjectFormSetting(projectId, blueprintId, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
    });
    const timeline = (data: string) =>
        writer.call('POST', `/projects/${projectId}/blueprints/${blueprintId}/timeline/form/create`, {
            items: [{ label: field.label, data }],
        });
    const publicForm = (data: string) =>
        fetch(`${baseUrl}/chainlists/projects/${projectId}/blueprints/${blueprintId}/form/create`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([{ label: field.label, data }]),
        });

    expect((await timeline('2.76')).status).toBe(422);
    expect((await timeline('2.75')).status).toBe(201);
    expect((await publicForm('-0.51')).status).toBe(422);
    expect((await publicForm('-0.5')).status).toBe(201);
    expect(await rowCount(projectId)).toBe(2);
});

it('enforces the configured text length up to 100 in Timeline and public form submissions', async () => {
    const writer = await signin('text form writer', 'WRITE');
    const { blueprintId, projectId } = await projectFor('text limits', writer.employee.id);
    const setLimit = (max: number) =>
        prisma.pipelineBlueprint.update({
            where: { id: blueprintId },
            data: { form: [{ label: 'Name', type: 'text', min: 1, max, required: true }] },
        });
    await setLimit(100);
    await upsertProjectFormSetting(projectId, blueprintId, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
    });
    const timeline = (length: number) =>
        writer.call('POST', `/projects/${projectId}/blueprints/${blueprintId}/timeline/form/create`, {
            items: [{ label: 'Name', data: 'x'.repeat(length) }],
        });
    const publicForm = (length: number) =>
        fetch(`${baseUrl}/chainlists/projects/${projectId}/blueprints/${blueprintId}/form/create`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([{ label: 'Name', data: 'x'.repeat(length) }]),
        });

    expect((await timeline(100)).status).toBe(201);
    expect((await publicForm(100)).status).toBe(201);
    expect((await timeline(101)).status).toBe(422);
    expect((await publicForm(101)).status).toBe(422);
    await setLimit(40);
    expect((await timeline(41)).status).toBe(422);
    expect((await publicForm(41)).status).toBe(422);
    expect(await rowCount(projectId)).toBe(2);
});

it.each([false, true])('asks for a password in the general opener (blacklisted: %s)', async (blacklisted) => {
    const user = await signin('global form employee', 'READ');
    const { projectId, blueprintId } = await projectFor('global form', user.employee.id);
    if (blacklisted) {
        await prisma.pipelineProject.update({
            where: { id: projectId },
            data: { doer_mode: 'BLACKLIST', doer_list: { create: { doer_id: user.employee.id } } },
        });
    }
    await upsertProjectFormSetting(projectId, blueprintId, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: false,
        setting_password_protect_form: 'form-password',
    });
    const show = `/projects/${projectId}/blueprints/${blueprintId}/timeline/form/show`;
    expect(await (await user.call('GET', show)).json()).toMatchObject({ error: { form_password: 'required' } });
    expect(await (await user.call('GET', show, undefined, 'incorrect')).json()).toMatchObject({
        error: { form_password: 'incorrect' },
    });
    expect((await user.call('GET', show, undefined, 'form-password')).status).toBe(200);
    expect((await submitForm(user, projectId, blueprintId)).status).toBe(403);
    expect((await submitForm(user, projectId, blueprintId, 'form-password')).status).toBe(201);
});

it('accepts URL query fields for public and Timeline submissions and gives explicit body values precedence', async () => {
    const user = await signin('query form writer', 'READ');
    const { projectId, blueprintId } = await projectFor('query form', user.employee.id);
    await upsertProjectFormSetting(projectId, blueprintId, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
    });
    const params = new URLSearchParams({ Name: 'Site A & B + Lot #2' });
    const publicEndpoint = `${baseUrl}/chainlists/projects/${projectId}/blueprints/${blueprintId}/form/create`;
    const publicResponse = await fetch(`${publicEndpoint}?${params}`, { method: 'POST' });
    expect(publicResponse.status).toBe(201);
    expect(await publicResponse.json()).toMatchObject({
        data: { row: { form_data: [{ label: 'Name', data: 'Site A & B + Lot #2' }] } },
    });
    const timelineEndpoint = `/projects/${projectId}/blueprints/${blueprintId}/timeline/form/create?${params}`;
    const timelineResponse = await user.call('POST', timelineEndpoint);
    expect(timelineResponse.status).toBe(201);
    const bodyResponse = await user.call('POST', timelineEndpoint, {
        items: [{ label: 'Name', data: 'From body' }],
    });
    expect(bodyResponse.status).toBe(201);
    expect(await bodyResponse.json()).toMatchObject({
        data: { row: { form_data: [{ label: 'Name', data: 'From body' }] } },
    });
    expect((await fetch(`${publicEndpoint}?Name=${'x'.repeat(101)}`, { method: 'POST' })).status).toBe(422);
});

it('checks whether responses are enabled before asking for a password', async () => {
    const user = await signin('password precedence');
    const { projectId, blueprintId } = await projectFor('password precedence', user.employee.id, false);
    const path = `/projects/${projectId}/blueprints/${blueprintId}`;
    const configure = (external: boolean) =>
        upsertProjectFormSetting(projectId, blueprintId, {
            setting_internal_form_enabled: false,
            setting_external_form_enabled: external,
            setting_password_protect_form: 'form-password',
        });

    await configure(false);
    const dialog = await user.call('GET', `${path}/timeline/form/show`);
    expect(dialog.status).toBe(403);
    expect(await dialog.json()).toMatchObject({ message: 'Form is not accepting responses.' });
    const closedPage = await user.call('GET', `${path}/form/show`);
    expect(await closedPage.json()).toMatchObject({ data: { setting_external_form_enabled: false, form: [] } });
    expect((await user.call('POST', `${path}/form/create`, [{ label: 'Name', data: 'one' }])).status).toBe(403);
    expect((await user.call('POST', `${path}/types/photo/create`)).status).toBe(403);

    await configure(true);
    const lockedPage = await user.call('GET', `${path}/form/show`);
    expect(lockedPage.status).toBe(401);
    expect(await lockedPage.json()).toMatchObject({ error: { form_password: 'required' } });
    expect((await user.call('GET', `${path}/form/show`, undefined, 'form-password')).status).toBe(200);
    const lockedUpload = await user.call('POST', `${path}/types/photo/create`);
    expect(lockedUpload.status).toBe(401);
    expect(await lockedUpload.json()).toMatchObject({ error: { form_password: 'required' } });
    expect((await user.call('POST', `${path}/types/photo/create`, undefined, 'form-password')).status).toBe(422);
});

it('rejects competing remarks and treats repeated Chainlist deletes as successful', async () => {
    const writer = await signin('concurrent Chainlist changes', 'WRITE');
    const { projectId, blueprintId } = await projectFor('concurrent Chainlist changes', writer.employee.id);
    const response = await submitForm(writer, projectId, blueprintId);
    expect(response.status).toBe(201);
    const { data } = (await response.json()) as { data: { row: { id: string; points: { id: string }[] } } };
    const taskId = data.row.points[0]!.id;
    const taskPath = `/projects/${projectId}/tasks/${taskId}`;
    const stepId = (await prisma.chainlistRowTask.findUniqueOrThrow({ where: { id: taskId } })).step_id;
    await prisma.pipelineBlueprintStepSetting.upsert({
        where: { step_id_name: { step_id: stepId, name: 'REMARKS' } },
        update: { status_bool: true },
        create: { step_id: stepId, name: 'REMARKS', status_bool: true },
    });
    const save = (remarks: string, expected_remarks: string | null) =>
        writer.call('PATCH', `${taskPath}/remarks`, { remarks, expected_remarks });
    expect((await save('First device', null)).status).toBe(200);
    expect((await save('Second device', null)).status).toBe(409);
    expect((await save('First device', null)).status).toBe(200);
    expect((await prisma.chainlistRowTask.findUniqueOrThrow({ where: { id: taskId } })).remarks).toBe('First device');

    const rowPath = `/timeline/projects/${projectId}/rows/${data.row.id}/remove`;
    const filePath = `/projects/${projectId}/blueprints/${blueprintId}/steps/${stepId}/types/photo/files/00000000000000000000000001.webp/remove`;
    expect((await writer.call('DELETE', filePath)).status).toBe(204);
    expect((await writer.call('DELETE', rowPath)).status).toBe(204);
    expect((await writer.call('DELETE', rowPath)).status).toBe(204);
    expect((await writer.call('DELETE', filePath)).status).toBe(204);
    expect((await save('Removed task', 'First device')).status).toBe(409);
});

it('serves step files only through the blueprint that owns the step', async () => {
    const reader = await signin('step file reader', 'READ');
    const own = await projectFor('step file owner', reader.employee.id);
    const other = await projectFor('step file other', reader.employee.id);
    const [ownStep, otherStep] = await Promise.all(
        [own.blueprintId, other.blueprintId].map((blueprint_id) =>
            prisma.pipelineBlueprintStep.findFirstOrThrow({ where: { blueprint_id }, select: { id: true } }),
        ),
    );
    const name = `${'7'.repeat(26)}.webp`;
    const folder = { projectId: own.projectId, blueprintId: own.blueprintId, stepId: ownStep!.id };
    const stored = resolveChainlistFile(folder, 'photo', name);
    await fs.mkdir(nodePath.dirname(stored.path), { recursive: true });
    await fs.writeFile(stored.path, 'step-photo');
    try {
        const base = `/projects/${own.projectId}/blueprints`;
        const ownResponse = await reader.call(
            'GET',
            `${base}/${own.blueprintId}/steps/${ownStep!.id}/types/photo/files/${name}/show`,
        );
        expect(ownResponse.status).toBe(200);
        expect(await ownResponse.text()).toBe('step-photo');
        expect(
            (
                await reader.call(
                    'GET',
                    `${base}/${own.blueprintId}/steps/${otherStep!.id}/types/photo/files/${name}/show`,
                )
            ).status,
        ).toBe(404);
        expect(
            (
                await reader.call(
                    'GET',
                    `${base}/${other.blueprintId}/steps/${ownStep!.id}/types/photo/files/${name}/show`,
                )
            ).status,
        ).toBe(404);
        expect(
            (
                await reader.call(
                    'GET',
                    `${base}/${own.blueprintId}/steps/${ownStep!.id}/types/document/files/${name}/show`,
                )
            ).status,
        ).toBe(404);
    } finally {
        await fs.rm(nodePath.join(nodePath.dirname(stored.path), '..', '..', '..'), { recursive: true, force: true });
    }
});

it('rejects traversal in blueprint and step ids of file routes', async () => {
    const reader = await signin('traversal reader', 'READ');
    const { projectId, blueprintId } = await projectFor('traversal route', reader.employee.id);
    const step = await prisma.pipelineBlueprintStep.findFirstOrThrow({ where: { blueprint_id: blueprintId } });
    const name = `${'8'.repeat(26)}.webp`;
    const base = `/projects/${projectId}/blueprints`;
    for (const id of ['..%2F..', '%2E%2E', '..%5C..', 'a%2Fb']) {
        const blueprintRoute = await reader.call('GET', `${base}/${id}/types/photo/files/${name}/show`);
        expect([400, 404, 422]).toContain(blueprintRoute.status);
        const stepRoute = await reader.call('GET', `${base}/${blueprintId}/steps/${id}/types/photo/files/${name}/show`);
        expect([400, 404, 422]).toContain(stepRoute.status);
        const stepBlueprintRoute = await reader.call(
            'GET',
            `${base}/${id}/steps/${step.id}/types/photo/files/${name}/show`,
        );
        expect([400, 404, 422]).toContain(stepBlueprintRoute.status);
    }
    expect((await reader.call('GET', `${base}/${blueprintId}/types/photo/files/..%2F..%2F.env/show`)).status).toBe(422);
});
