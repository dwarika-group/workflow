import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { TASK_CACHE_KEY, TASK_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { fetchUnplanned, searchUnplanned } from 'modules/checklists/unplanned/unplanned.service';
import { postponeTask, updateTaskRemarks, withdrawTask } from 'modules/checklists/checklists.service';
import { iRemarks, iRevision } from 'modules/checklists/checklists.validation';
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
    if (taskId) await prisma.checklistTask.deleteMany({ where: { id: taskId } });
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

    it('keeps cached lists ordered across years when a task is postponed', async () => {
        const { id, employeeId } = await createTask(0);
        const task = await prisma.checklistTask.findUniqueOrThrow({ where: { id } });
        const dueInDecember = new Date(Date.UTC(2026, 11, 31));
        const dueInJanuary = new Date(Date.UTC(2027, 0, 1));
        await prisma.checklistTask.update({ where: { id }, data: { planned_at: dueInDecember } });
        const other = await prisma.checklistTask.create({
            data: { name: task.name, assigner_id: employeeId, doer_id: employeeId, planned_at: date(-1) },
        });
        vi.setSystemTime(dueInDecember);
        try {
            const idsFor = async (order: 'OLDEST' | 'NEWEST') =>
                (await fetchUnplanned(employeeId, 1, order)).tasks.map((item) => item.id);

            expect(await idsFor('OLDEST')).toEqual([other.id, id]);
            expect(await idsFor('NEWEST')).toEqual([id, other.id]);
            await postponeTask(id, employeeId, dueInJanuary);
            expect(await idsFor('OLDEST')).toEqual([other.id, id]);
            expect(await idsFor('NEWEST')).toEqual([id, other.id]);
        } finally {
            await prisma.checklistTask.delete({ where: { id: other.id } });
        }
    });

    it('allows the assigner to move an overdue task to another past date, today or day six', async () => {
        const { id, employeeId } = await createTask(-5);
        await expect(postponeTask(id, employeeId, date(-5))).rejects.toMatchObject({ code: 409 });
        await expect(postponeTask(id, employeeId, date(7))).rejects.toMatchObject({ code: 422 });
        await expect(postponeTask(id, employeeId, date(-3))).resolves.toMatchObject({ planned_at: date(-3) });
        await expect(postponeTask(id, employeeId, date(0))).resolves.toMatchObject({ planned_at: date(0) });
    });

    it('lets only the assigner withdraw an incomplete overdue task', async () => {
        const { id, employeeId } = await createTask(-4);
        await expect(withdrawTask(id, 'another-employee')).rejects.toMatchObject({ code: 403 });
        await expect(withdrawTask(id, employeeId)).resolves.toMatchObject({ assigner_id: employeeId });
    });

    it('shares remarks with both participants, refreshes cached lists and saves a postponed date with its remark', async () => {
        const { id, employeeId } = await createTask(0);
        const doer = await createEmployee(scope, 'Checklist remark doer');
        await prisma.checklistTask.update({ where: { id }, data: { doer_id: doer.id } });
        await expect(postponeTask(id, doer.id, date(1))).rejects.toMatchObject({ code: 403 });
        await expect(withdrawTask(id, doer.id)).rejects.toMatchObject({ code: 403 });
        expect((await fetchUnplanned(doer.id)).tasks[0]).not.toHaveProperty('remarks');
        await expect(updateTaskRemarks(id, 'another-employee', 'Outsider')).rejects.toMatchObject({ code: 403 });
        const search = () => searchUnplanned(doer.id, 'postponement');
        expect((await search()).tasks[0]).not.toHaveProperty('remarks');
        await updateTaskRemarks(id, doer.id, 'Doer note');
        const cached = await redisRecord.get(TASK_CACHE_KEY(id, await redis.get(TASK_REVISION_KEY(id))));
        expect(JSON.parse(cached ?? 'null')).toMatchObject({ remarks: 'Doer note' });
        expect((await search()).tasks[0]?.remarks).toBe('Doer note');
        expect((await fetchUnplanned(doer.id)).tasks[0]?.remarks).toBe('Doer note');
        await updateTaskRemarks(id, employeeId, 'Assigner note');
        await expect(postponeTask(id, employeeId, date(0), 'Rejected note')).rejects.toMatchObject({ code: 409 });
        expect((await fetchUnplanned(doer.id)).tasks[0]?.remarks).toBe('Assigner note');
        await expect(postponeTask(id, employeeId, date(1), 'New date confirmed')).resolves.toMatchObject({
            remarks: 'New date confirmed',
            planned_at: date(1),
        });
        expect((await fetchUnplanned(doer.id)).tasks[0]?.remarks).toBe('New date confirmed');
        expect(iRemarks.schema.safeParse({ remarks: 'x'.repeat(301) }).success).toBe(false);
        expect(iRemarks.schema.safeParse({ remarks: '' }).success).toBe(false);
        expect(iRevision.schema.parse(undefined)).toEqual({});
        await postponeTask(id, employeeId, date(2), null);
        expect((await fetchUnplanned(doer.id)).tasks[0]).not.toHaveProperty('remarks');
        await expect(withdrawTask(id, employeeId)).resolves.toMatchObject({ doer_id: doer.id });
        expect((await fetchUnplanned(doer.id)).tasks).toEqual([]);
    });

    it('rejects the original date and any earlier date', async () => {
        const { id, employeeId } = await createTask(3);
        await expect(postponeTask(id, employeeId, date(3))).rejects.toMatchObject({ code: 409 });
        await expect(postponeTask(id, employeeId, date(2))).rejects.toMatchObject({ code: 409 });
    });

    it('accepts day seven and rejects any postponement beyond it', async () => {
        const { id, employeeId } = await createTask(6);
        await expect(postponeTask(id, employeeId, date(7))).resolves.toMatchObject({ planned_at: date(7) });
        await expect(postponeTask(id, employeeId, date(8))).rejects.toMatchObject({ code: 422 });
        await expect(postponeTask(id, employeeId, date(7))).rejects.toMatchObject({ code: 409 });
    });
});
