import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { buildReminderText, run } from 'modules/checklists/reminder.job';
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

const giveChecklistTask = async (employeeId: string) => {
    const task = await prisma.checklistTask.create({
        data: { assigner_id: employeeId, doer_id: employeeId, name: 'Reminder test task', planned_at: new Date() },
        select: { id: true },
    });
    checklistTaskIds.push(task.id);
};

describe('hourly reminder', () => {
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
        expect(sent.find((m) => m.phone === bothPhone)?.text).toBe(
            "Reminder: you have 2 pending tasks (1 in Checklists, 1 in Chainlists), don't forget to complete them before time.",
        );
        expect(sent.find((m) => m.phone === stepsPhone)?.text).toBe(
            "Reminder: you have 1 pending task in Chainlists, don't forget to complete it before time.",
        );
        expect(sent.some((m) => m.phone === idlePhone)).toBe(false);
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
        expect(sent.find((m) => m.phone === doerPhone)?.text).toBe(
            'Reminder: you have 1 task awaiting verification from your assigner.',
        );
        expect(sent.find((m) => m.phone === assignerPhone)?.text).toBe(
            'Reminder: you have 1 task waiting for your verification.',
        );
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

    it('keeps the old wording for the doer when only verification is left', () => {
        expect(buildReminderText(counts({ awaiting: 2 }))).toBe(
            'Reminder: you have 2 tasks awaiting verification from your assigner.',
        );
    });

    it('names both lists and the verification count', () => {
        expect(buildReminderText(counts({ checklist: 1, chainlist: 2, awaiting: 1 }))).toBe(
            "Reminder: you have 3 pending tasks (1 in Checklists, 2 in Chainlists) and 1 awaiting verification, don't forget to complete them before time.",
        );
    });

    it('tells the assigner what is waiting for their verification', () => {
        expect(buildReminderText(counts({ toVerify: 1 }))).toBe(
            'Reminder: you have 1 task waiting for your verification.',
        );
        expect(buildReminderText(counts({ checklist: 1, toVerify: 3 }))).toBe(
            "Reminder: you have 1 pending task in Checklists, don't forget to complete it before time. You also have 3 tasks waiting for your verification.",
        );
    });

    it('sends nothing when there is nothing to do', () => {
        expect(buildReminderText(counts({}))).toBeNull();
    });
});
