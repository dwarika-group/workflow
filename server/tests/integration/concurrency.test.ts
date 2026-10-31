import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { resolveTaskSubmission, assignTaskDoer } from 'modules/chainlists/chainlists.service';
import { createScope, createEmployee, pickEmployees } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('concurrent task resolution', () => {
    it('only lets one of two concurrent doers resolve the same task', async () => {
        const [a, b] = await pickEmployees(2);
        const bp = await prisma.pipelineBlueprint.create({
            data: {
                name: `Test concurrent resolve ${Date.now()}`,
                description: 'concurrency race test',
                form: [],
            },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const step = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 0,
                name: 'Concurrent resolve test step',
                type: 'STEP',
                duration: 60,
                settings: { create: stepSettingCreates({ setting_yes_action: 'STOP', setting_no_action: 'STOP' }) },
                doers: { create: [{ doer_id: a!.id }, { doer_id: b!.id }] },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test concurrent resolve project ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });
        const row = await prisma.chainlistRow.create({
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
                            step_id: step.id,
                            doer_id: null,
                            planned_at: new Date(),
                        },
                    ],
                },
            },
            select: { tasks: { select: { id: true } } },
        });
        const taskId = row.tasks[0]!.id;

        const results = await Promise.allSettled([
            resolveTaskSubmission(taskId, 'COMPLETED', a!.id),
            resolveTaskSubmission(taskId, 'CANCELLED', b!.id),
        ]);

        const succeeded = results.filter((r) => r.status === 'fulfilled');
        const failed = results.filter((r) => r.status === 'rejected');
        expect(succeeded).toHaveLength(1);
        expect(failed).toHaveLength(1);
        expect((failed[0] as PromiseRejectedResult).reason.message).toMatch(/already been resolved/i);

        const final = await prisma.chainlistRowTask.findUnique({
            where: { id: taskId },
            select: { completed_at: true, cancelled_at: true },
        });
        const resolvedFields = [final!.completed_at, final!.cancelled_at].filter((v) => v !== null);
        expect(resolvedFields).toHaveLength(1);
    });
});

describe('concurrent doer assignment', () => {
    it('only lets one of two concurrent assignments claim the same choose-doer task', async () => {
        const [a, b] = await pickEmployees(2);
        const c = await createEmployee(scope, 'concurrent choose');
        const bp = await prisma.pipelineBlueprint.create({
            data: {
                name: `Test concurrent choose ${Date.now()}`,
                description: 'concurrency race test',
                form: [],
            },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const s0 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 0,
                name: 'Concurrent choose test step zero',
                type: 'STEP',
                duration: 60,
                doers: { create: [{ doer_id: a!.id }] },
            },
            select: { id: true },
        });
        const s1 = await prisma.pipelineBlueprintStep.create({
            data: {
                blueprint_id: bp.id,
                position: 1,
                name: 'Concurrent choose test step one',
                type: 'STEP',
                duration: 60,
                settings: {
                    create: stepSettingCreates({
                        setting_choose_doer: true,
                        setting_yes_action: 'STOP',
                        setting_no_action: 'STOP',
                    }),
                },
                doers: { create: [{ doer_id: b!.id }, { doer_id: c!.id }] },
            },
            select: { id: true },
        });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test concurrent choose project ${Date.now()}` },
            select: { id: true },
        });
        scope.track({ projectId: project.id });
        const now = new Date();
        const row = await prisma.chainlistRow.create({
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
                            step_id: s0.id,
                            doer_id: a!.id,
                            planned_at: new Date(now.getTime() - 3600000),
                            completed_at: new Date(now.getTime() - 3000000),
                        },
                        {
                            project_id: project.id,
                            blueprint_id: bp.id,
                            step_id: s1.id,
                            doer_id: null,
                            planned_at: null,
                        },
                    ],
                },
            },
            select: { tasks: { select: { id: true, step_id: true }, orderBy: { step: { position: 'asc' } } } },
        });
        const taskId = row.tasks[1]!.id;

        const results = await Promise.allSettled([
            assignTaskDoer(taskId, { choice: 'DOER', employee_id: b!.id }, a!.id),
            assignTaskDoer(taskId, { choice: 'DOER', employee_id: c!.id }, a!.id),
        ]);

        const succeeded = results.filter((r) => r.status === 'fulfilled');
        const failed = results.filter((r) => r.status === 'rejected');
        expect(succeeded).toHaveLength(1);
        expect(failed).toHaveLength(1);
        expect((failed[0] as PromiseRejectedResult).reason.message).toMatch(/already been assigned/i);

        const final = await prisma.chainlistRowTask.findUnique({ where: { id: taskId }, select: { doer_id: true } });
        expect([b!.id, c!.id]).toContain(final!.doer_id);
    });
});
