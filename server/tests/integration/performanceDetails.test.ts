import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { invalidateDetails, listDetails } from 'modules/performance/details/details.service';
import { createScope, pickEmployees } from '../fixtures';

let scope = createScope();
let checklistTaskIds: string[] = [];
afterEach(async () => {
    if (checklistTaskIds.length > 0) {
        await prisma.checklistTask.deleteMany({ where: { id: { in: checklistTaskIds } } });
        checklistTaskIds = [];
    }
    await scope.cleanup();
    scope = createScope();
});

const inDays = (n: number) => new Date(Date.now() + n * 86400000);

describe('performance details', () => {
    it('classifies checklist tasks as unplanned, delegated or repeating, and splits pending from delayed', async () => {
        const [self, other] = await pickEmployees(2);

        const rule = await prisma.checklistTaskRepeating.create({
            data: {
                doer_id: self!.id,
                name: `Test details repeating rule ${Date.now()}`,
                frequency: 'DAILY',
                starts_at: new Date(),
            },
            select: { id: true },
        });

        const rows = await prisma.checklistTask.createManyAndReturn({
            data: [
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    name: 'Self-assigned pending task',
                    priority: 'LOW',
                    planned_at: inDays(1),
                },
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    name: 'Self-assigned overdue task',
                    priority: 'LOW',
                    planned_at: inDays(-2),
                },
                {
                    assigner_id: other!.id,
                    doer_id: self!.id,
                    name: 'Assigned by someone else',
                    priority: 'LOW',
                    planned_at: inDays(1),
                },
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    repeating_id: rule.id,
                    name: 'Recurring task',
                    priority: 'LOW',
                    planned_at: inDays(1),
                },
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    name: 'Already completed task',
                    priority: 'LOW',
                    planned_at: inDays(-1),
                    completed_at: new Date(),
                },
            ],
            select: { id: true },
        });
        checklistTaskIds = rows.map((r) => r.id);

        await invalidateDetails(self!.id);
        const result = await listDetails(self!.id, inDays(-7), inDays(7), 1);
        const byName = new Map(result.details.map((d) => [d.name, d]));

        expect(byName.get('Self-assigned pending task')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'PENDING',
        });
        expect(byName.get('Self-assigned overdue task')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'DELAYED',
        });
        expect(byName.get('Assigned by someone else')).toMatchObject({
            source: 'Checklists/Delegated',
            status: 'PENDING',
        });
        expect(byName.get('Recurring task')).toMatchObject({
            source: 'Checklists/Repeating',
            status: 'PENDING',
        });
        expect(byName.has('Already completed task')).toBe(false);

        await prisma.checklistTaskRepeating.delete({ where: { id: rule.id } });
    });

    it('names and sources a chainlist task by its step, blueprint and project', async () => {
        const [doer] = await pickEmployees(1);

        const blueprint = await prisma.pipelineBlueprint.create({
            data: { name: `Test details blueprint ${Date.now()}`, description: 'test', form_schema: [] },
            select: { id: true, name: true },
        });
        scope.track({ blueprintId: blueprint.id });
        const step = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: blueprint.id,
                position: 0,
                name: 'Verify delivery',
                type: 'STEP',
                duration: 30,
                settings: { create: stepSettingCreates({ setting_yes_action: 'STOP', setting_no_action: 'STOP' }) },
                doers: { create: [{ doer_id: doer!.id }] },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: blueprint.id, name: `Test details project ${Date.now()}` },
            select: { id: true, name: true },
        });
        scope.track({ projectId: project.id });
        const row = await prisma.chainlistRow.create({
            data: { project_id: project.id, blueprint_id: blueprint.id, serial_number: 1, form_data: [] },
            select: { id: true },
        });
        await prisma.chainlistRowTask.create({
            data: {
                row_id: row.id,
                project_id: project.id,
                blueprint_id: blueprint.id,
                step_id: step.id,
                planned_at: inDays(1),
            },
        });

        await invalidateDetails(doer!.id);
        const result = await listDetails(doer!.id, inDays(-7), inDays(7), 1);
        expect(result.details).toContainEqual(
            expect.objectContaining({
                name: 'Verify delivery',
                source: `Chainlists/${blueprint.name}/${project.name}`,
                status: 'PENDING',
            }),
        );
    });
});
