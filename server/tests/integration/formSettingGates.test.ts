import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { addTimelineRow, fetchPublicForm } from 'modules/chainlists/chainlists.service';
import { findProjectById, upsertProjectFormSetting } from 'modules/chainlists/timeline/timeline.model';
import { shapeProject } from 'modules/chainlists/timeline/timeline.view';
import { createScope, createBlueprint, createProject, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const NOT_ACCEPTING = 'Form not accepting responses.';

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
            const { doerId, blueprintId, projectId } = await setupProject();
            await setFormSetting(projectId, blueprintId, internal, external);

            const doerSubmission = addTimelineRow(projectId, [], blueprintId, doerId);
            if (internal) await expect(doerSubmission).resolves.toMatchObject({ project_id: projectId });
            else await expect(doerSubmission).rejects.toThrow(NOT_ACCEPTING);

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
        });
        expect(project).toMatchObject({ setting_internal_form_enabled: true, setting_external_form_enabled: false });
    });
});
