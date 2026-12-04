import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { prisma } from 'config/database.config';
import { generateTokens } from 'util/token.util';
import { errorHandler } from 'middleware/error.middleware';
import chainlists from 'modules/chainlists/chainlists.routes';
import { upsertProjectFormSetting } from 'modules/chainlists/timeline/timeline.model';
import { createScope, createEmployee, createBlueprint, createProject } from '../fixtures';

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
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/chainlists`;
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
        fetch(`${baseUrl}${path}`, {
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
        `/timeline/project/${projectId}/row/create`,
        {
            blueprint_id: blueprintId,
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

        const path = `/project/${projectId}/blueprint/${blueprintId}`;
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
        writer.call('POST', `/timeline/project/${projectId}/row/create`, {
            blueprint_id: blueprintId,
            items: [{ label: field.label, data }],
        });
    const publicForm = (data: string) =>
        fetch(`${baseUrl}/project/${projectId}/blueprint/${blueprintId}/form/create`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([{ label: field.label, data }]),
        });

    expect((await timeline('2.76')).status).toBe(400);
    expect((await timeline('2.75')).status).toBe(201);
    expect((await publicForm('-0.51')).status).toBe(400);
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
        writer.call('POST', `/timeline/project/${projectId}/row/create`, {
            blueprint_id: blueprintId,
            items: [{ label: 'Name', data: 'x'.repeat(length) }],
        });
    const publicForm = (length: number) =>
        fetch(`${baseUrl}/project/${projectId}/blueprint/${blueprintId}/form/create`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify([{ label: 'Name', data: 'x'.repeat(length) }]),
        });

    expect((await timeline(100)).status).toBe(201);
    expect((await publicForm(100)).status).toBe(201);
    expect((await timeline(101)).status).toBe(422);
    expect((await publicForm(101)).status).toBe(422);
    await setLimit(40);
    expect((await timeline(41)).status).toBe(400);
    expect((await publicForm(41)).status).toBe(400);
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
    const show = `/project/${projectId}/blueprint/${blueprintId}/timeline/form/show`;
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
    const publicEndpoint = `${baseUrl}/project/${projectId}/blueprint/${blueprintId}/form/create`;
    const publicResponse = await fetch(`${publicEndpoint}?${params}`, { method: 'POST' });
    expect(publicResponse.status).toBe(201);
    expect(await publicResponse.json()).toMatchObject({
        data: { row: { form_data: [{ label: 'Name', data: 'Site A & B + Lot #2' }] } },
    });
    const timelineEndpoint = `/timeline/project/${projectId}/row/create?${params}`;
    const timelineResponse = await user.call('POST', timelineEndpoint, { blueprint_id: blueprintId });
    expect(timelineResponse.status).toBe(201);
    const bodyResponse = await user.call('POST', timelineEndpoint, {
        blueprint_id: blueprintId,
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
    const path = `/project/${projectId}/blueprint/${blueprintId}`;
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
    expect((await user.call('POST', `${path}/form/upload/photo/create`)).status).toBe(403);

    await configure(true);
    const lockedPage = await user.call('GET', `${path}/form/show`);
    expect(lockedPage.status).toBe(401);
    expect(await lockedPage.json()).toMatchObject({ error: { form_password: 'required' } });
    expect((await user.call('GET', `${path}/form/show`, undefined, 'form-password')).status).toBe(200);
});
