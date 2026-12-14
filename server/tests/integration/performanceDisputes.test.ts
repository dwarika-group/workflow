import { DEVICES_REVISION_KEY } from 'modules/attendance/devices/devices.constants';
import { redisRecord } from 'config/redisRecord.config';
import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { getCacheRevision, redis } from 'config/cache.config';
import { completeTask } from 'modules/checklists/checklists.service';
import { requestRevision, verifyTask } from 'modules/checklists/delegated/delegated.service';
import { ANALYZE_EMPLOYEE_REVISION, ANALYZE_KEY } from 'modules/performance/analyze/analyze.constants';
import { toZonedDateKey } from 'util/timezone.util';
import { stepSettingCreates } from 'util/settings.util';
import { invalidateDisputes, listDisputes } from 'modules/performance/disputes/disputes.service';
import { analyzeEmployee, invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { createBlueprint, createEmployee, createProject, createRow, createScope, pickEmployees } from '../fixtures';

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
const inHours = (n: number) => new Date(Date.now() + n * 3600000);

describe('performance disputes', () => {
    it('lists pending and delayed unplanned, repeating and outgoing delegated checklist tasks', async () => {
        const [self, other] = await pickEmployees(2);

        const rule = await prisma.checklistTaskRepeating.create({
            data: {
                doer_id: self!.id,
                name: `Test disputes repeating rule ${Date.now()}`,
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
                    repeating_id: rule.id,
                    name: 'Recurring task completed late',
                    priority: 'LOW',
                    planned_at: inDays(-2),
                    completed_at: new Date(),
                },
                {
                    assigner_id: self!.id,
                    doer_id: other!.id,
                    name: 'Delegated pending task',
                    priority: 'LOW',
                    planned_at: inDays(1),
                },
                {
                    assigner_id: self!.id,
                    doer_id: other!.id,
                    name: 'Delegated task completed late',
                    priority: 'LOW',
                    planned_at: inDays(-2),
                    completed_at: new Date(),
                },
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    name: 'Completed after its date',
                    priority: 'LOW',
                    planned_at: inDays(-1),
                    completed_at: new Date(),
                },
                {
                    assigner_id: self!.id,
                    doer_id: self!.id,
                    name: 'Completed on time',
                    priority: 'LOW',
                    planned_at: inDays(1),
                    completed_at: new Date(),
                },
            ],
            select: { id: true },
        });
        checklistTaskIds = rows.map((r) => r.id);

        await invalidateDisputes(self!.id);
        const result = await listDisputes(self!.id, inDays(-7), inDays(7), 1);
        const byName = new Map(result.disputes.map((d) => [d.name, d]));

        expect(byName.get('Self-assigned pending task')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'PENDING',
        });
        expect(byName.get('Self-assigned overdue task')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'PENDING',
        });
        expect(byName.get('Assigned by someone else')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'PENDING',
        });
        expect(byName.get('Recurring task')).toMatchObject({
            source: 'Checklists/Repeating',
            status: 'PENDING',
        });
        expect(byName.get('Recurring task completed late')).toMatchObject({
            source: 'Checklists/Repeating',
            status: 'DELAYED',
        });
        expect(byName.get('Delegated pending task')).toMatchObject({
            source: 'Checklists/Delegated',
            status: 'PENDING',
        });
        expect(byName.get('Delegated task completed late')).toMatchObject({
            source: 'Checklists/Delegated',
            status: 'DELAYED',
        });
        expect(byName.get('Completed after its date')).toMatchObject({
            source: 'Checklists/Unplanned',
            status: 'DELAYED',
        });
        expect(byName.has('Completed on time')).toBe(false);

        const search = await listDisputes(self!.id, inDays(-7), inDays(7), 1, 'OLDEST', '"completed on time"');
        expect(search.disputes).toEqual([expect.objectContaining({ name: 'Completed on time', status: 'COMPLETED' })]);

        await prisma.checklistTaskRepeating.delete({ where: { id: rule.id } });
    });

    it('lists exactly the tasks the report counts as incomplete', async () => {
        const employee = await createEmployee(scope, 'disputes report');

        const checklist = await prisma.checklistTask.createManyAndReturn({
            data: [
                { name: 'Not done, due later', planned_at: inDays(1) },
                { name: 'Not done, overdue', planned_at: inDays(-2) },
                { name: 'Done on time', planned_at: inDays(1), completed_at: new Date() },
                { name: 'Done late', planned_at: inDays(-2), completed_at: new Date() },
            ].map((t) => ({ ...t, assigner_id: employee.id, doer_id: employee.id, priority: 'LOW' as const })),
            select: { id: true, name: true },
        });
        checklistTaskIds = checklist.map((r) => r.id);

        const target = await createBlueprint(scope, 'disputes link target', [{}], employee.id);
        const blueprint = await createBlueprint(
            scope,
            'disputes report',
            [{}, {}, {}, { utility: true }, { type: 'LINK', linkBlueprintId: target.id }],
            employee.id,
        );
        await prisma.pipelineBlueprintStepDoer.create({
            data: { step_id: blueprint.steps[4]!.id, doer_id: employee.id },
        });
        const project = await createProject(scope, blueprint.id, 'disputes report');
        const states = [
            { planned: inHours(-1) },
            { planned: inHours(1), completed: new Date() },
            { planned: inHours(-2), completed: new Date() },
            { planned: inHours(-1) },
            { planned: inHours(-1) },
        ];
        const row = await createRow(
            project.id,
            blueprint.id,
            blueprint.steps.map((s) => s.id),
            (i) => states[i]!,
        );
        const chainlist = row.tasks;

        const checklistId = (name: string) => checklist.find((t) => t.name === name)!.id;
        await invalidateAnalyze(employee.id);
        const from = inDays(-7);
        const to = inDays(7);
        const report = await analyzeEmployee(employee.id, { from, to });
        const { disputes } = await listDisputes(employee.id, from, to, 1);

        expect(new Map(disputes.map((d) => [d.id, d.status]))).toEqual(
            new Map([
                [checklistId('Not done, due later'), 'PENDING'],
                [checklistId('Not done, overdue'), 'PENDING'],
                [checklistId('Done late'), 'DELAYED'],
                [chainlist[0]!.id, 'PENDING'],
                [chainlist[2]!.id, 'DELAYED'],
            ]),
        );
        expect(report.received).toMatchObject({ total: 7, completed: 2, delayed: 2, pending: 3 });
        expect(report.delegated).toMatchObject({ total: 0, completed: 0, delayed: 0, pending: 0 });
        expect(disputes.filter((d) => d.status === 'PENDING')).toHaveLength(report.received.pending);
        expect(disputes.filter((d) => d.status === 'DELAYED')).toHaveLength(report.received.delayed);

        const search = await listDisputes(employee.id, from, to, 1, 'NEWEST', 'completed');
        expect(search.disputes).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ id: checklistId('Done on time'), status: 'COMPLETED' }),
                expect.objectContaining({ id: chainlist[1]!.id, status: 'COMPLETED' }),
            ]),
        );
    });

    it('rebuilds legacy cached reports and refreshes both sides of a delegated task', async () => {
        const assigner = await createEmployee(scope, 'performance assigner');
        const doer = await createEmployee(scope, 'performance doer');
        const from = inDays(-7);
        const to = inDays(7);
        const range = { from, to };
        const task = await prisma.checklistTask.create({
            data: {
                assigner_id: assigner.id,
                doer_id: doer.id,
                name: 'Delegated performance task',
                planned_at: inDays(1),
            },
        });
        checklistTaskIds.push(task.id);
        const report = () => analyzeEmployee(assigner.id, range);
        const doerReport = () => analyzeEmployee(doer.id, range);
        const taskDisputes = async (employeeId: string) =>
            (await listDisputes(employeeId, from, to)).disputes.find((dispute) => dispute.id === task.id);
        const cacheKey = ANALYZE_KEY(
            assigner.id,
            toZonedDateKey(from),
            toZonedDateKey(to),
            await getCacheRevision(ANALYZE_EMPLOYEE_REVISION(assigner.id)),
            await getCacheRevision(DEVICES_REVISION_KEY),
        );
        await redis.set(cacheKey, JSON.stringify({ assignments: { assigned: 8 }, deadlines: {} }), 'EX', 60);

        const first = await report();
        expect(first.delegated).toMatchObject({ total: 1, completed: 0, delayed: 0, pending: 1 });
        expect(first.received.total).toBe(0);
        expect((await doerReport()).received).toMatchObject({ total: 1, completed: 0, delayed: 0, pending: 1 });
        expect(await taskDisputes(assigner.id)).toMatchObject({ source: 'Checklists/Delegated', status: 'PENDING' });
        expect(await taskDisputes(doer.id)).toMatchObject({ source: 'Checklists/Unplanned', status: 'PENDING' });

        await completeTask(task.id, doer.id);
        await redisRecord.set(cacheKey, first, 60);
        expect((await report()).delegated).toMatchObject({ total: 1, completed: 1, delayed: 0, pending: 0 });
        expect((await doerReport()).received.completed).toBe(1);
        expect(await taskDisputes(assigner.id)).toBeUndefined();
        expect(await taskDisputes(doer.id)).toBeUndefined();

        await requestRevision(task.id, assigner.id);
        expect((await report()).delegated.pending).toBe(1);
        expect((await doerReport()).received.pending).toBe(1);
        expect(await taskDisputes(assigner.id)).toMatchObject({ status: 'PENDING' });
        expect(await taskDisputes(doer.id)).toMatchObject({ status: 'PENDING' });

        await verifyTask(task.id, assigner.id);
        expect((await report()).delegated).toMatchObject({ total: 1, completed: 1, delayed: 0, pending: 0 });
    });

    it('names and sources a chainlist task by its step, blueprint and project', async () => {
        const [doer] = await pickEmployees(1);

        const blueprint = await prisma.pipelineBlueprint.create({
            data: { name: `Test disputes blueprint ${Date.now()}`, description: 'test', form: [] },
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
            data: { blueprint_id: blueprint.id, name: `Test disputes project ${Date.now()}` },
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

        await invalidateDisputes(doer!.id);
        const result = await listDisputes(doer!.id, inDays(-7), inDays(7), 1);
        expect(result.disputes).toContainEqual(
            expect.objectContaining({
                name: 'Verify delivery',
                serial_number: 1,
                step_number: 1,
                source: `Chainlists/${blueprint.name}/${project.name}`,
                status: 'PENDING',
            }),
        );
    });
});
