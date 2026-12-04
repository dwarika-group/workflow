import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { redis } from 'config/cache.config';
import {
    REMINDER_CHAINLIST_TASKS_REVISION,
    REMINDER_CHECKLIST_TASKS_REVISION,
    REMINDER_EMPLOYEES_REVISION,
} from 'modules/checklists/reminder.constants';
import { completeTask, createTasks } from 'modules/checklists/checklists.service';
import { loadPendingReminderCount } from 'modules/checklists/reminder.cache';
import { resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { updateProject } from 'modules/pipelines/projects/projects.service';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { notifyDoers } from 'modules/chainlists/timeline/timeline.notify';
import { prisma } from 'config/database.config';
import { buildReminderMessage, isReminderHour, nextReminderAt, run } from 'modules/checklists/reminder.job';
import { getZonedMinutesSinceMidnight, toZonedUTCDay } from 'util/timezone.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { findPendingTasks } from 'modules/performance/disputes/disputes.model';
import { listDisputes } from 'modules/performance/disputes/disputes.service';
import { createScope, createEmployee, createBlueprint, createProject, createRow } from '../fixtures';

const sent = vi.hoisted(() => [] as { phone?: string; text: string; subject?: string; expiresInSeconds?: number }[]);

vi.mock('util/notification.util', () => ({
    enqueueNotification: (message: { phone?: string; text: string; subject?: string; expiresInSeconds?: number }) => {
        sent.push(message);
        return Promise.resolve(true);
    },
    toWhatsappNumber: (_code: string, phone: string) => phone,
}));

vi.mock('util/office.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/office.util')>()),
    createCalendar: async () => ({
        officeCloseReason: () => null,
        isOfficeClosed: () => false,
        isOnLeave: async () => false,
    }),
}));

vi.mock('util/timezone.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/timezone.util')>()),
    isWithinWorkingHours: () => true,
}));

let scope = createScope();
let checklistTaskIds: string[] = [];

beforeEach(async () => {
    vi.setSystemTime(atZoned(9, 0));
    await redis.del(REMINDER_EMPLOYEES_REVISION);
});

afterEach(async () => {
    vi.useRealTimers();
    if (checklistTaskIds.length > 0) await prisma.checklistTask.deleteMany({ where: { id: { in: checklistTaskIds } } });
    checklistTaskIds = [];
    sent.length = 0;
    await scope.cleanup();
    scope = createScope();
});

const phoneOf = async (employeeId: string) =>
    (await prisma.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { phone: true } })).phone;

const giveActiveStep = async (employeeId: string, label: string) => {
    const blueprint = await createBlueprint(scope, label, [{}, {}], employeeId);
    const project = await createProject(scope, blueprint.id, label);
    const row = await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) => ({ planned: i === 0 ? new Date() : null }),
    );
    return { project, row };
};

const giveChecklistTask = async (employeeId: string, plannedAt = new Date()) => {
    const task = await prisma.checklistTask.create({
        data: { assigner_id: employeeId, doer_id: employeeId, name: 'Reminder test task', planned_at: plannedAt },
        select: { id: true },
    });
    checklistTaskIds.push(task.id);
    return task.id;
};

const base = new Date('2026-11-12T06:30:00Z');
const atZoned = (hour: number, minute: number) =>
    new Date(base.getTime() + (hour * 60 + minute - getZonedMinutesSinceMidnight(base)) * 60000);

describe('three-hour reminder', () => {
    it('sends only every third hour even when work is due today', async () => {
        const mixed = await createEmployee(scope, 'reminder mixed deadlines');
        const later = await createEmployee(scope, 'reminder later deadlines');
        const today = toZonedUTCDay(base);
        const tomorrow = new Date(today.getTime() + 86400000);
        await giveChecklistTask(mixed.id, today);
        await giveChecklistTask(mixed.id, tomorrow);
        await giveChecklistTask(later.id, tomorrow);
        const mixedPhone = await phoneOf(mixed.id);
        const laterPhone = await phoneOf(later.id);
        const messageFor = (phone: string) => sent.filter((item) => item.phone === phone).map((item) => item.text);

        try {
            vi.setSystemTime(atZoned(10, 0));
            await run();
            expect(messageFor(mixedPhone)).toEqual([]);
            expect(messageFor(laterPhone)).toEqual([]);

            sent.length = 0;
            vi.setSystemTime(atZoned(12, 0));
            await run();
            expect(messageFor(mixedPhone)).toEqual([
                "Reminder: you have 2 pending tasks, don't forget to complete them before time.",
            ]);
            expect(messageFor(laterPhone)).toEqual([
                "Reminder: you have 1 pending task, don't forget to complete it before time.",
            ]);
        } finally {
            vi.useRealTimers();
        }
    });

    it('expires queued reminders before the following hour and skips a missed slot', async () => {
        const employee = await createEmployee(scope, 'reminder expiry');
        await giveChecklistTask(employee.id);
        const phone = await phoneOf(employee.id);
        const slot = atZoned(9, 0);

        vi.setSystemTime(atZoned(9, 55));
        await run(slot);
        expect(sent.find((item) => item.phone === phone)?.expiresInSeconds).toBe(300);

        sent.length = 0;
        vi.setSystemTime(atZoned(10, 0));
        await run(slot);
        expect(sent.some((item) => item.phone === phone)).toBe(false);
    });

    it('counts steps waiting in Chainlists together with Checklists tasks', async () => {
        const both = await createEmployee(scope, 'reminder both');
        const stepsOnly = await createEmployee(scope, 'reminder steps');
        const nothing = await createEmployee(scope, 'reminder idle');
        await giveActiveStep(both.id, 'reminder both');
        await giveChecklistTask(both.id);
        await giveActiveStep(stepsOnly.id, 'reminder steps');

        await run();

        const bothPhone = await phoneOf(both.id);
        const stepsPhone = await phoneOf(stepsOnly.id);
        const idlePhone = await phoneOf(nothing.id);
        expect(sent.filter((m) => m.phone === bothPhone).map((m) => m.text)).toEqual([
            "Reminder: you have 2 pending tasks, don't forget to complete them before time.",
        ]);
        expect(sent.filter((m) => m.phone === stepsPhone).map((m) => m.text)).toEqual([
            "Reminder: you have 1 pending task, don't forget to complete it before time.",
        ]);
        expect(sent.some((m) => m.phone === idlePhone)).toBe(false);
    });

    it('sends nothing to someone who turned Task Reminders off', async () => {
        const muted = await createEmployee(scope, 'reminder muted');
        await giveChecklistTask(muted.id);
        await giveActiveStep(muted.id, 'reminder muted');
        await prisma.employeeSetting.create({
            data: { employee_id: muted.id, name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false },
        });

        await run();

        const mutedPhone = await phoneOf(muted.id);
        expect(sent.some((m) => m.phone === mutedPhone)).toBe(false);
    });

    it('lists exactly the pending work that Performance Disputes shows', async () => {
        const employee = await createEmployee(scope, 'reminder details');
        await giveActiveStep(employee.id, 'reminder details');
        await giveChecklistTask(employee.id);

        const pending = await findPendingTasks(employee.id);
        const { disputes } = await listDisputes(
            employee.id,
            new Date(Date.now() - 86400000),
            new Date(Date.now() + 86400000),
        );

        expect(disputes.map((d) => d.id).sort()).toEqual(
            [...pending.checklistTasks, ...pending.chainlistTasks].map((t) => t.id).sort(),
        );
        expect(pending.chainlistTasks).toHaveLength(1);
        expect(pending.checklistTasks).toHaveLength(1);
    });

    it('excludes completed tasks awaiting verification for both the doer and the assigner', async () => {
        const assigner = await createEmployee(scope, 'reminder assigner');
        const doer = await createEmployee(scope, 'reminder doer');
        const task = await prisma.checklistTask.create({
            data: {
                assigner_id: assigner.id,
                doer_id: doer.id,
                name: 'Reminder verification task',
                planned_at: new Date(),
                completed_at: new Date(),
            },
            select: { id: true },
        });
        checklistTaskIds.push(task.id);

        await run();

        const doerPhone = await phoneOf(doer.id);
        const assignerPhone = await phoneOf(assigner.id);
        expect(sent.some((item) => item.phone === doerPhone || item.phone === assignerPhone)).toBe(false);
    });

    it('counts work planned for later days in both lists, like Checklists always has', async () => {
        const employee = await createEmployee(scope, 'reminder later');
        const blueprint = await createBlueprint(scope, 'reminder later', [{}, {}], employee.id);
        const project = await createProject(scope, blueprint.id, 'reminder later');
        const tomorrow = new Date(Date.now() + 86400000);
        await createRow(
            project.id,
            blueprint.id,
            blueprint.steps.map((s) => s.id),
            (i) => ({ planned: i === 0 ? tomorrow : null }),
        );
        const task = await prisma.checklistTask.create({
            data: { assigner_id: employee.id, doer_id: employee.id, name: 'Reminder later task', planned_at: tomorrow },
            select: { id: true },
        });
        checklistTaskIds.push(task.id);

        const pending = await findPendingTasks(employee.id);

        expect(pending.checklistTasks).toHaveLength(1);
        expect(pending.chainlistTasks).toHaveLength(1);
    });

    it('does not count steps that are not active yet, finished or skipped', async () => {
        const employee = await createEmployee(scope, 'reminder states');
        const blueprint = await createBlueprint(scope, 'reminder states', [{}, {}, {}], employee.id);
        const project = await createProject(scope, blueprint.id, 'reminder states');
        const row = await createRow(
            project.id,
            blueprint.id,
            blueprint.steps.map((s) => s.id),
            (i) => (i === 0 ? { planned: new Date(), completed: new Date() } : { planned: null }),
        );
        await prisma.chainlistRowTask.update({
            where: { id: row.tasks[1]!.id },
            data: { planned_at: new Date(), cancelled_at: new Date() },
        });

        const pending = await findPendingTasks(employee.id);

        expect(pending.chainlistTasks).toEqual([]);
    });
});

describe('reminder wording and cadence', () => {
    it('uses the exact combined count', () => {
        expect(buildReminderMessage(1)).toBe(
            "Reminder: you have 1 pending task, don't forget to complete it before time.",
        );
        expect(buildReminderMessage(101)).toBe(
            "Reminder: you have 101 pending tasks, don't forget to complete them before time.",
        );
    });

    it('uses fixed local clock slots every three hours', () => {
        const slots = [0, 3, 6, 9, 12, 15, 18, 21];
        for (let hour = 0; hour < 24; hour++) {
            expect(isReminderHour(atZoned(hour, 0))).toBe(slots.includes(hour));
            expect(isReminderHour(atZoned(hour, 30))).toBe(false);
        }
        expect(nextReminderAt(atZoned(8, 59))).toBe(atZoned(9, 0).getTime());
        expect(nextReminderAt(atZoned(9, 0))).toBe(atZoned(12, 0).getTime());
        expect(nextReminderAt(atZoned(21, 0))).toBe(atZoned(24, 0).getTime());
    });
});

describe('task notifications', () => {
    it('invalidates a warm reminder count on completion', async () => {
        const employee = await createEmployee(scope, 'reminder cached employee');
        const id = await giveChecklistTask(employee.id);
        const phone = await phoneOf(employee.id);
        await run();
        expect(sent.filter((item) => item.phone === phone)).toHaveLength(1);

        await completeTask(id, employee.id);
        sent.length = 0;
        vi.setSystemTime(atZoned(12, 0));
        await run();
        expect(sent.some((item) => item.phone === phone)).toBe(false);
    });

    it('invalidates Chainlist counts after resolving a step or changing project access', async () => {
        const employee = await createEmployee(scope, 'reminder cache access');
        const { project, row } = await giveActiveStep(employee.id, 'reminder cache project');
        await giveChecklistTask(employee.id);
        expect(await loadPendingReminderCount(employee.id)).toBe(2);
        const checklistRevision = await redis.get(REMINDER_CHECKLIST_TASKS_REVISION(employee.id));

        await updateProject(project.id, {
            name: 'Reminder cache project',
            doer_mode: 'BLACKLIST',
            doer_ids: [employee.id],
        });
        expect(await loadPendingReminderCount(employee.id)).toBe(1);
        await updateProject(project.id, { name: 'Reminder cache project', doer_mode: 'EVERYONE', doer_ids: [] });
        expect(await loadPendingReminderCount(employee.id)).toBe(2);

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', employee.id);
        expect(await loadPendingReminderCount(employee.id)).toBe(2);
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', employee.id);
        expect(await loadPendingReminderCount(employee.id)).toBe(1);
        expect(await redis.get(REMINDER_CHECKLIST_TASKS_REVISION(employee.id))).toBe(checklistRevision);
    });

    it('preserves both reminder caches when only Performance needs refreshing', async () => {
        const employee = await createEmployee(scope, 'reminder cache independence');
        expect(await loadPendingReminderCount(employee.id)).toBe(0);
        const keys = [REMINDER_CHECKLIST_TASKS_REVISION(employee.id), REMINDER_CHAINLIST_TASKS_REVISION(employee.id)];
        const revisions = await redis.mget(...keys);
        expect(revisions.every(Boolean)).toBe(true);

        await invalidateAnalyze(employee.id);

        expect(await redis.mget(...keys)).toEqual(revisions);
    });

    it('notifies only the enabled delegated doer and includes the full checklist task name', async () => {
        const assigner = await createEmployee(scope, 'assignment owner');
        const enabled = await createEmployee(scope, 'assignment enabled');
        const muted = await createEmployee(scope, 'assignment muted');
        await prisma.employeeSetting.create({
            data: { employee_id: muted.id, name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false },
        });
        const name = 'Review the full task name, including the details at the end';
        const planned_at = toZonedUTCDay(base);
        const { results } = await createTasks(
            assigner.id,
            [assigner, enabled, muted].map(({ id }) => ({ name, doer_id: id, planned_at, priority: 'LOW' as const })),
            true,
        );
        for (const result of results) checklistTaskIds.push(result.data.id);

        expect(sent).toEqual([
            expect.objectContaining({
                phone: await phoneOf(enabled.id),
                text: `Assigned: ${name}`,
                subject: expect.stringMatching(/^Task Assigned( — .+)?$/),
            }),
        ]);
    });

    it('records a past delegated task as completed and verified without sending an assignment alert', async () => {
        const assigner = await createEmployee(scope, 'late entry assigner');
        const doer = await createEmployee(scope, 'late entry doer');
        const planned_at = toZonedUTCDay(base);
        planned_at.setUTCDate(planned_at.getUTCDate() - 1);
        const { results } = await createTasks(
            assigner.id,
            [
                {
                    name: 'Record the work from yesterday',
                    doer_id: doer.id,
                    planned_at,
                    priority: 'LOW',
                },
            ],
            true,
        );
        const task = results[0]!.data;
        checklistTaskIds.push(task.id);
        expect(task).toMatchObject({ planned_at, completed_at: planned_at, verified_at: planned_at });
        expect(sent).toHaveLength(0);
    });

    it('includes the Chainlist row number and respects the same master setting', async () => {
        const enabled = await createEmployee(scope, 'chainlist notify enabled');
        const muted = await createEmployee(scope, 'chainlist notify muted');
        await prisma.employeeSetting.create({
            data: { employee_id: muted.id, name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false },
        });

        await notifyDoers({
            doerIds: [enabled.id, muted.id],
            serialNumber: 31,
            blueprintName: 'Purchasing',
            projectName: 'Depot',
            stepName: 'Check receipt',
        });

        expect(sent).toEqual([
            expect.objectContaining({
                phone: await phoneOf(enabled.id),
                text: 'Assigned: Purchasing of Depot: Check receipt: #31.',
                subject: expect.stringMatching(/^Task Assigned( — .+)?$/),
            }),
        ]);
    });
});
