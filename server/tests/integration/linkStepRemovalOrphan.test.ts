import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { removeBlueprintStep } from 'modules/pipelines/blueprints/blueprints.service';
import { createScope, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('removing a LINK step', () => {
    it('deletes the rows it spawned in the linked blueprint instead of orphaning them', async () => {
        const [emp] = await pickEmployees(1);

        const child = await prisma.pipelineBlueprint.create({
            data: { name: `Test link orphan child ${Date.now()}`, description: 'test', form_schema: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: child.id });
        const childStep = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: child.id,
                position: 0,
                name: 'Child step',
                type: 'STEP',
                duration: 30,
                settings: { create: stepSettingCreates({ setting_yes_action: 'STOP', setting_no_action: 'STOP' }) },
                doers: { create: [{ doer_id: emp!.id }] },
            },
            select: { id: true },
        });

        const parent = await prisma.pipelineBlueprint.create({
            data: { name: `Test link orphan parent ${Date.now()}`, description: 'test', form_schema: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: parent.id });
        const linkStep = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: parent.id,
                position: 0,
                name: 'Parent link step',
                type: 'LINK',
                duration: 0,
                link_blueprint_id: child.id,
            },
            select: { id: true },
        });

        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: parent.id, name: `Test link orphan project ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });

        const parentRow = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: parent.id,
                serial_number: 1,
                form_data: [],
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: parent.id,
                            step_id: linkStep.id,
                            planned_at: new Date(),
                        },
                    ],
                },
            },
            select: { tasks: { select: { id: true } } },
        });
        const linkTaskId = parentRow.tasks[0]!.id;

        const childRow = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: child.id,
                serial_number: 1,
                form_data: [],
                row_task_id: linkTaskId,
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: child.id,
                            step_id: childStep.id,
                            planned_at: new Date(),
                            attachments: [
                                { type: 'photo', url: '/api/v1/chainlists/task/fake/upload/photo/fake123.webp/show' },
                            ],
                        },
                    ],
                },
            },
            select: { id: true },
        });

        const result = await removeBlueprintStep(linkStep.id);

        const after = await prisma.chainlistRow.findUnique({ where: { id: childRow.id } });
        expect(after).toBeNull();
        expect(result.removedRows).toEqual([{ id: childRow.id, project_id: project.id, blueprint_id: child.id }]);
    });
});
