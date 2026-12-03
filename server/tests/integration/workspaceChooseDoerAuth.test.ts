import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { fetchWorkspaceTasks, queryWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { updateEmployee } from 'modules/employees/employees.service';
import { createBlueprint, createEmployee, createProject, createRow, createScope, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('workspace choose-doer candidate authorization', () => {
    it('only shows the candidate to doers of the previous step', async () => {
        const [empA, empB] = await pickEmployees(2);
        const bp = await prisma.pipelineBlueprint.create({
            data: { name: `Test choose-doer auth ${Date.now()}`, description: 'test', form: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const step0 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 0,
                name: 's0',
                type: 'STEP',
                duration: 60,
                doers: { create: [{ doer_id: empA!.id }] },
            },
            select: { id: true },
        });
        const step1 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 1,
                name: 's1',
                type: 'STEP',
                duration: 60,
                settings: {
                    create: stepSettingCreates({
                        setting_choose_doer: true,
                        setting_yes_action: 'STOP',
                        setting_no_action: 'STOP',
                    }),
                },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test choose-doer proj ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });
        const now = new Date();
        await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: bp.id,
                serial_number: 1,
                form_data: [],
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: bp.id,
                            step_id: step0.id,
                            planned_at: now,
                            completed_at: now,
                        },
                        { project_id: project.id, blueprint_id: bp.id, step_id: step1.id, planned_at: null },
                    ],
                },
            },
        });

        const forDoer = await fetchWorkspaceTasks(bp.id, empA!.id);
        expect(forDoer.tasks.some((t) => t.step_id === step1.id)).toBe(true);

        const forNonDoer = await fetchWorkspaceTasks(bp.id, empB!.id).catch(() => ({ tasks: [] }));
        expect(forNonDoer.tasks.some((t) => t.step_id === step1.id)).toBe(false);
    });
});

it('matches assigned doer names and designations and refreshes results when a designation changes', async () => {
    const reader = await createEmployee(scope, 'Workspace reader');
    const colleague = await createEmployee(scope, 'Workspace locksmith');
    await updateEmployee(colleague.id, { designation: 'Access Coordinator' }, false);

    const { id: blueprintId, steps } = await createBlueprint(
        scope,
        'doer terms',
        [{ doerIds: [reader.id, colleague.id] }],
        reader.id,
    );
    const project = await createProject(scope, blueprintId, 'doer terms');
    const shared = await createRow(project.id, blueprintId, [steps[0]!.id], () => ({ planned: new Date() }));
    const assigned = await createRow(project.id, blueprintId, [steps[0]!.id], () => ({ planned: new Date() }));
    await prisma.chainlistRowTask.updateMany({ where: { row_id: assigned.id }, data: { doer_id: reader.id } });

    const searchRows = async (term: string) =>
        (await queryWorkspaceTasks(blueprintId, term, reader.id)).tasks.map(({ row_id }) => row_id);

    expect(await searchRows('locksmith coordinator')).toEqual([shared.id]);
    expect(await searchRows('workspace reader')).toEqual(expect.arrayContaining([shared.id, assigned.id]));
    await updateEmployee(colleague.id, { designation: 'Security Technician' }, false);
    expect(await searchRows('locksmith coordinator')).toEqual([]);
    expect(await searchRows('locksmith technician')).toEqual([shared.id]);
});
