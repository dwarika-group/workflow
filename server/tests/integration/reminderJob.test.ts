import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { buildReminderMessages, isReminderHour, run } from 'modules/checklists/reminder.job';
import { getZonedMinutesSinceMidnight, toZonedUTCDay } from 'util/timezone.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { findPendingTasks } from 'modules/performance/details/details.model';
import { listDetails } from 'modules/performance/details/details.service';
import { createScope, createEmployee, createBlueprint, createProject, createRow } from '../fixtures';

const sent = vi.hoisted(() => [] as { phone?: string; text: string }[]);

vi.mock('util/notification.util', () => ({
    enqueueNotification: (message: { phone?: string; text: string }) => {
        sent.push(message);
        return Promise.resolve(true);
    },
    toWhatsappNumber: (_code: string, phone: string) => phone,
}));

vi.mock('util/office.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/office.util')>()),
    createCalendar: async () => ({ isOfficeClosed: () => false, isOnLeave: async () => false }),
}));

vi.mock('util/timezone.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/timezone.util')>()),
    isWithinWorkingHours: () => true,
}));

let scope = createScope();
let checklistTaskIds: string[] = [];

afterEach(async () => {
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
    await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) => ({ planned: i === 0 ? new Date() : null }),
    );
};

const giveChecklistTask = async (employeeId: string, plannedAt = new Date()) => {
    const task = await prisma.checklistTask.create({
        data: { assigner_id: employeeId, doer_id: employeeId, name: 'Reminder test task', planned_at: plannedAt },
        select: { id: true },
    });
    checklistTaskIds.push(task.id);
};

const base = new Date('2026-11-12T06:30:00Z');
const atZoned = (hour: number, minute: number) =>
    new Date(base.getTime() + (hour * 60 + minute - getZonedMinutesSinceMidnight(base)) * 60000);

describe('hourly reminder', () => {
    it('uses today or overdue work to send hourly while keeping the full pending counts', async () => {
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
            vi.setSystemTime(atZoned(10, 30));
            await run();
            expect(messageFor(mixedPhone)).toEqual([
                "Reminder: you have 2 pending tasks in Checklists, don't forget to complete them before time.",
            ]);
            expect(messageFor(laterPhone)).toEqual([]);

            sent.length = 0;
            vi.setSystemTime(atZoned(12, 30));
            await run();
            expect(messageFor(mixedPhone)).toEqual([
                "Reminder: you have 2 pending tasks in Checklists, don't forget to complete them before time.",
            ]);
            expect(messageFor(laterPhone)).toEqual([
                "Reminder: you have 1 pending task in Checklists, don't forget to complete it before time.",
            ]);
        } finally {
            vi.useRealTimers();
        }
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
            "Reminder: you have 1 pending task in Checklists, don't forget to complete it before time.",
            "Reminder: you have 1 pending task in Chainlists, don't forget to complete it before time.",
        ]);
        expect(sent.filter((m) => m.phone === stepsPhone).map((m) => m.text)).toEqual([
            "Reminder: you have 1 pending task in Chainlists, don't forget to complete it before time.",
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

    it('lists exactly the pending work that Performance details shows', async () => {
        const employee = await createEmployee(scope, 'reminder details');
        await giveActiveStep(employee.id, 'reminder details');
        await giveChecklistTask(employee.id);

        const pending = await findPendingTasks(employee.id);
        const { details } = await listDetails(
            employee.id,
            new Date(Date.now() - 86400000),
            new Date(Date.now() + 86400000),
        );

        expect(details.map((d) => d.id).sort()).toEqual(
            [...pending.checklistTasks, ...pending.chainlistTasks].map((t) => t.id).sort(),
        );
        expect(pending.chainlistTasks).toHaveLength(1);
        expect(pending.checklistTasks).toHaveLength(1);
    });

    it('reminds the doer and the assigner, each from their side, about a task awaiting verification', async () => {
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
        expect(sent.filter((m) => m.phone === doerPhone).map((m) => m.text)).toEqual([
            'Reminder: you have 1 task in Checklists awaiting verification from your assigner.',
        ]);
        expect(sent.filter((m) => m.phone === assignerPhone).map((m) => m.text)).toEqual([
            'Reminder: you have 1 task in Checklists waiting for your verification.',
        ]);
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

describe('reminder wording', () => {
    const counts = (c: Partial<{ checklist: number; chainlist: number; awaiting: number; toVerify: number }>) => ({
        checklist: 0,
        chainlist: 0,
        awaiting: 0,
        toVerify: 0,
        ...c,
    });

    it('sends Checklists and Chainlists as two separate messages', () => {
        expect(buildReminderMessages(counts({ checklist: 2, chainlist: 3 }))).toEqual([
            "Reminder: you have 2 pending tasks in Checklists, don't forget to complete them before time.",
            "Reminder: you have 3 pending tasks in Chainlists, don't forget to complete them before time.",
        ]);
    });

    it('keeps verification in the Checklists message', () => {
        expect(buildReminderMessages(counts({ checklist: 1, chainlist: 2, awaiting: 1 }))).toEqual([
            "Reminder: you have 1 pending task in Checklists and 1 awaiting verification, don't forget to complete it before time.",
            "Reminder: you have 2 pending tasks in Chainlists, don't forget to complete them before time.",
        ]);
        expect(buildReminderMessages(counts({ awaiting: 2 }))).toEqual([
            'Reminder: you have 2 tasks in Checklists awaiting verification from your assigner.',
        ]);
    });

    it('tells the assigner what is waiting for their verification', () => {
        expect(buildReminderMessages(counts({ toVerify: 1 }))).toEqual([
            'Reminder: you have 1 task in Checklists waiting for your verification.',
        ]);
        expect(buildReminderMessages(counts({ checklist: 1, toVerify: 3 }))).toEqual([
            "Reminder: you have 1 pending task in Checklists, don't forget to complete it before time. You also have 3 tasks waiting for your verification.",
        ]);
    });

    it('sends nothing when there is nothing to do', () => {
        expect(buildReminderMessages(counts({}))).toEqual([]);
    });
});

describe('reminder cadence', () => {
    const today = toZonedUTCDay(base);
    const day = (offset: number) => new Date(today.getTime() + offset * 86400000);
    const deadlines = { checklist: [day(2)], chainlist: [day(3)], awaiting: [day(1)], toVerify: [day(5)] };

    it('uses every third hour of the shift when all pending work is dated later', () => {
        expect(isReminderHour(deadlines, '09:00', atZoned(9, 30))).toBe(true);
        expect(isReminderHour(deadlines, '09:00', atZoned(10, 30))).toBe(false);
        expect(isReminderHour(deadlines, '09:00', atZoned(11, 30))).toBe(false);
        expect(isReminderHour(deadlines, '09:00', atZoned(12, 30))).toBe(true);
        expect(isReminderHour(deadlines, '09:00', atZoned(8, 30))).toBe(false);
    });

    it('switches to hourly for any item dated today or overdue', () => {
        const hour = atZoned(10, 30);
        expect(isReminderHour({ ...deadlines, checklist: [day(-1)] }, '09:00', hour)).toBe(true);
        expect(isReminderHour({ ...deadlines, chainlist: [atZoned(16, 30)] }, '09:00', hour)).toBe(true);
        expect(isReminderHour({ ...deadlines, awaiting: [today] }, '09:00', hour)).toBe(true);
        expect(isReminderHour({ ...deadlines, toVerify: [today] }, '09:00', hour)).toBe(true);
    });
});
