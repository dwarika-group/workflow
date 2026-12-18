import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import {
    addTimelineRow,
    createRowForForm,
    fetchPublicForm,
    requireAuthenticatedFormEntry,
} from 'modules/chainlists/chainlists.service';
import { findProjectById } from 'modules/chainlists/timeline/timeline.model';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { shapeProject } from 'modules/chainlists/timeline/timeline.view';
import { createScope, createBlueprint, createProject, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const NOT_ACCEPTING = 'Form is not accepting responses.';

const setupProject = async () => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, 'form setting gates', [{}], doer!.id);
    const project = await createProject(scope, blueprint.id, 'form setting gates');
    await prisma.pipelineProject.update({ where: { id: project.id }, data: { start_number: null } });
    return { doerId: doer!.id, blueprintId: blueprint.id, projectId: project.id };
};

const setFormSetting = (projectId: string, blueprintId: string, internal: boolean, external: boolean) =>
    upsertProjectFormSetting(projectId, blueprintId, {
        setting_internal_form_enabled: internal,
        setting_external_form_enabled: external,
    });

describe('form setting gates', () => {
    it.each([
        { internal: false, external: false },
        { internal: true, external: false },
        { internal: false, external: true },
        { internal: true, external: true },
    ])(
        'internal=$internal external=$external: each form follows only its own setting',
        async ({ internal, external }) => {
            const { blueprintId, projectId } = await setupProject();
            await setFormSetting(projectId, blueprintId, internal, external);

            const internalSubmission = requireAuthenticatedFormEntry(projectId, blueprintId, null).then((form) =>
                createRowForForm(form, []),
            );
            if (internal) await expect(internalSubmission).resolves.toMatchObject({ project_id: projectId });
            else await expect(internalSubmission).rejects.toThrow('Form is not accepting responses.');

            const publicSubmission = addTimelineRow(projectId, [], blueprintId);
            if (external) await expect(publicSubmission).resolves.toMatchObject({ project_id: projectId });
            else await expect(publicSubmission).rejects.toThrow(NOT_ACCEPTING);
        },
    );

    it('reports only the external setting on the public form payload', async () => {
        const { blueprintId, projectId } = await setupProject();

        await setFormSetting(projectId, blueprintId, true, false);
        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({ setting_external_form_enabled: false });

        await setFormSetting(projectId, blueprintId, false, true);
        expect(await fetchPublicForm(projectId, blueprintId)).toMatchObject({ setting_external_form_enabled: true });
    });

    it('shapes both settings per blueprint on the project', async () => {
        const { blueprintId, projectId } = await setupProject();
        await setFormSetting(projectId, blueprintId, true, false);

        const project = shapeProject((await findProjectById(projectId))!);

        expect(project.form_settings[blueprintId]).toEqual({
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
            password_required: false,
        });
        expect(project).toMatchObject({ setting_internal_form_enabled: true, setting_external_form_enabled: false });
    });
});

describe('form password setting', () => {
    const withPassword = (projectId: string, blueprintId: string, external: boolean, password?: string | null) =>
        upsertProjectFormSetting(projectId, blueprintId, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: external,
            ...(password !== undefined ? { setting_password_protect_form: password } : {}),
        });

    it('stores the password, keeps it when a save leaves it out and clears it when set to null', async () => {
        const { blueprintId, projectId } = await setupProject();

        expect(await withPassword(projectId, blueprintId, true, 'Open#25')).toMatchObject({
            setting_password_protect_form: 'Open#25',
        });
        expect(await withPassword(projectId, blueprintId, true)).toMatchObject({
            setting_password_protect_form: 'Open#25',
        });
        expect(await withPassword(projectId, blueprintId, true, null)).toMatchObject({
            setting_password_protect_form: null,
        });
    });

    it('keeps the password on its own, whether external responses are on or off', async () => {
        const { blueprintId, projectId } = await setupProject();
        await withPassword(projectId, blueprintId, true, 'Open#25');

        expect(await withPassword(projectId, blueprintId, false)).toMatchObject({
            setting_external_form_enabled: false,
            setting_password_protect_form: 'Open#25',
        });
        expect(await withPassword(projectId, blueprintId, false, 'Closed#9')).toMatchObject({
            setting_external_form_enabled: false,
            setting_password_protect_form: 'Closed#9',
        });
    });

    it('keeps each form of a project on its own password', async () => {
        const [doer] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'form password child', [{}], doer!.id);
        const { blueprintId, projectId } = await setupProject();
        await withPassword(projectId, blueprintId, true, 'RootOnly');
        await withPassword(projectId, child.id, true);

        const project = shapeProject((await findProjectById(projectId))!);

        expect(project.form_settings[blueprintId]).toMatchObject({
            password_required: true,
        });
        expect(project.form_settings[blueprintId]).not.toHaveProperty('setting_password_protect_form');
        expect(project.form_settings[child.id]).toMatchObject({ password_required: false });
    });
});
