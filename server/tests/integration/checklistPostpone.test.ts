import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { postponeTask } from 'modules/checklists/checklists.service';
import { createEmployee, createScope } from '../fixtures';

vi.mock('util/office.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/office.util')>()),
    createCalendar: async () => ({ officeCloseReason: () => null, isOnLeave: async () => false }),
}));

let scope = createScope();
let taskId: string | undefined;
const date = (day: number) => new Date(Date.UTC(2026, 10, 20 + day));

const createTask = async (dueIn: number) => {
    vi.setSystemTime(date(0));
    const employee = await createEmployee(scope, 'Checklist postponement');
    const task = await prisma.checklistTask.create({
        data: {
            name: 'Checklist postponement',
            assigner_id: employee.id,
            doer_id: employee.id,
            planned_at: date(dueIn),
        },
    });
    taskId = task.id;
    return { employeeId: employee.id, id: task.id };
};

afterEach(async () => {
    vi.useRealTimers();
    if (taskId) await prisma.checklistTask.delete({ where: { id: taskId } });
    taskId = undefined;
    await scope.cleanup();
    scope = createScope();
});

describe('postponing a checklist task', () => {
    it('accepts tomorrow if the task is due today', async () => {
        const { id, employeeId } = await createTask(0);
        await expect(postponeTask(id, employeeId, date(1))).resolves.toMatchObject({ planned_at: date(1) });
        await expect(prisma.checklistTask.findUnique({ where: { id } })).resolves.toMatchObject({
            planned_at: date(1),
        });
    });

    it('rejects the original date and any earlier date', async () => {
        const { id, employeeId } = await createTask(3);
        await expect(postponeTask(id, employeeId, date(3))).rejects.toMatchObject({ code: 422 });
        await expect(postponeTask(id, employeeId, date(2))).rejects.toMatchObject({ code: 422 });
    });

    it('accepts day seven and rejects any postponement beyond it', async () => {
        const { id, employeeId } = await createTask(6);
        await expect(postponeTask(id, employeeId, date(7))).resolves.toMatchObject({ planned_at: date(7) });
        await expect(postponeTask(id, employeeId, date(8))).rejects.toMatchObject({ code: 422 });
        await expect(postponeTask(id, employeeId, date(7))).rejects.toMatchObject({ code: 422 });
    });
});
