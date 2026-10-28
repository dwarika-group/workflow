import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { createMissingTasks } from 'modules/chainlists/timeline/timeline.model';
import { createScope, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('concurrent lazy task backfill', () => {
    it('two concurrent backfills for the same row+step converge on a single task', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await prisma.pipelineBlueprint.create({
            data: { name: `Test backfill race ${Date.now()}`, description: 'backfill race test', form_schema: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const step = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 0,
                name: 'Backfill race test step',
                type: 'STEP',
                duration: 60,
                settings: { create: stepSettingCreates({ setting_yes_action: 'STOP', setting_no_action: 'STOP' }) },
                doers: { create: [{ doer_id: emp!.id }] },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test backfill race project ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });
        const row = await prisma.chainlistRow.create({
            data: { project_id: project.id, blueprint_id: bp.id, serial_number: 1, form_data: [] },
            select: { id: true },
        });

        const missingTask = {
            row_id: row.id,
            project_id: project.id,
            blueprint_id: bp.id,
            step_id: step.id,
            planned_at: null,
        };

        const results = await Promise.allSettled([
            createMissingTasks([missingTask]),
            createMissingTasks([missingTask]),
        ]);

        expect(results.every((r) => r.status === 'fulfilled')).toBe(true);

        const tasks = await prisma.chainlistRowTask.findMany({ where: { row_id: row.id, step_id: step.id } });
        expect(tasks).toHaveLength(1);
    });
});
