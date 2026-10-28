import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { fetchWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { createScope, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('workspace choose-doer candidate authorization', () => {
    it('only shows the candidate to doers of the previous step', async () => {
        const [empA, empB] = await pickEmployees(2);
        const bp = await prisma.pipelineBlueprint.create({
            data: { name: `Test choose-doer auth ${Date.now()}`, description: 'test', form_schema: [] },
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
