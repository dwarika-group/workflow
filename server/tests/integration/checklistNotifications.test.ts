import { afterEach, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { enqueueNotification } from 'util/notification.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { createTasks } from 'modules/checklists/checklists.service';
import { requestRevision } from 'modules/checklists/delegated/delegated.service';
import { run as runRepeating } from 'modules/checklists/repeating/repeating.job';
import { invalidateLeave, invalidateOffice } from 'util/office.util';
import { createEmployee, createScope } from '../fixtures';

vi.mock('util/notification.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/notification.util')>()),
    enqueueNotification: vi.fn().mockResolvedValue(undefined),
}));

const scope = createScope();
const onDuty = new Date('2099-11-18T05:30:00Z');
const offDuty = new Date('2099-11-18T14:00:00Z');
const closureIds: string[] = [];
const leaveIds: string[] = [];

afterEach(async () => {
    vi.useRealTimers();
    vi.clearAllMocks();
    await prisma.timetableClosure.deleteMany({ where: { id: { in: closureIds.splice(0) } } });
    await prisma.timetableLeave.deleteMany({ where: { id: { in: leaveIds.splice(0) } } });
    await Promise.all([invalidateOffice(), ...scope.employeeIds.map((id) => invalidateLeave(id))]);
    await prisma.checklistTask.deleteMany({ where: { doer_id: { in: scope.employeeIds } } });
    await prisma.checklistTaskRepeating.deleteMany({ where: { doer_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope.employeeIds.length = 0;
});

it('notifies delegated doers on duty, never self-assigned or repeating tasks, and uses the revision subject and text', async () => {
    const today = new Date('2099-11-18T00:00:00Z');
    const tomorrow = new Date('2099-11-19T00:00:00Z');
    const yesterday = new Date('2099-11-17T00:00:00Z');
    vi.setSystemTime(onDuty);
    const assigner = await createEmployee(scope, 'Assigning checker');
    const doer = await createEmployee(scope, 'Delegated checker');
    const base = { priority: 'LOW' as const, planned_at: tomorrow, doer_id: doer.id };
    const { results } = await createTasks(
        assigner.id,
        [
            { ...base, name: 'Delegated work item' },
            { ...base, name: 'Historical delegated work', planned_at: yesterday },
            { ...base, name: 'Unplanned self assignment', doer_id: assigner.id },
            { ...base, name: 'Daily scheduled work', doer_id: assigner.id, planned_at: today, frequency: 'DAILY' },
        ],
        true,
    );

    expect(enqueueNotification).toHaveBeenCalledTimes(1);
    expect(enqueueNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({
            text: 'Assigned: Delegated work item',
            subject: expect.stringContaining('Task Assigned'),
        }),
    );
    const delegatedId = results[0]!.data.id;
    await prisma.checklistTask.update({ where: { id: delegatedId }, data: { completed_at: today } });
    const revision = await requestRevision(delegatedId, assigner.id, 'Please verify the quantities.');
    expect(revision.task).toMatchObject({ completed_at: null, remarks: 'Please verify the quantities.' });
    expect(await prisma.checklistTask.findUnique({ where: { id: delegatedId } })).toMatchObject({
        completed_at: null,
        remarks: 'Please verify the quantities.',
    });
    expect(enqueueNotification).toHaveBeenCalledTimes(2);
    expect(enqueueNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({
            text: 'Revision: Delegated work item',
            subject: expect.stringContaining('Task Revision'),
        }),
    );

    vi.setSystemTime(new Date('2099-11-19T05:30:00Z'));
    await runRepeating();
    expect(
        await prisma.checklistTask.findFirst({
            where: { doer_id: assigner.id, name: 'Daily scheduled work', planned_at: tomorrow },
        }),
    ).not.toBeNull();
    expect(enqueueNotification).toHaveBeenCalledTimes(2);
});

it('sends no task notification out of duty hours, on leave, or when the office is closed', async () => {
    const day = new Date('2099-11-18T00:00:00Z');
    const tomorrow = new Date('2099-11-19T00:00:00Z');
    const assigner = await createEmployee(scope, 'DND assigner');
    const doer = await createEmployee(scope, 'DND doer');
    const assign = (name: string) =>
        createTasks(assigner.id, [{ name, planned_at: tomorrow, doer_id: doer.id, priority: 'LOW' }], true);

    vi.setSystemTime(offDuty);
    await assign('After hours work');
    expect(enqueueNotification).not.toHaveBeenCalled();

    vi.setSystemTime(onDuty);
    const leave = await prisma.timetableLeave.create({
        data: { employee_id: doer.id, note: 'DND leave', date: day },
        select: { id: true },
    });
    leaveIds.push(leave.id);
    await invalidateLeave(doer.id);
    await assign('Leave day work');
    expect(enqueueNotification).not.toHaveBeenCalled();

    await prisma.timetableLeave.deleteMany({ where: { id: { in: leaveIds.splice(0) } } });
    await invalidateLeave(doer.id);
    const closure = await prisma.timetableClosure.create({
        data: { employee_id: assigner.id, note: 'DND closure', date: day },
        select: { id: true },
    });
    closureIds.push(closure.id);
    await invalidateOffice();
    await assign('Closed day work');
    expect(enqueueNotification).not.toHaveBeenCalled();

    await prisma.timetableClosure.deleteMany({ where: { id: { in: closureIds.splice(0) } } });
    await invalidateOffice();
    await assign('On duty work');
    expect(enqueueNotification).toHaveBeenCalledOnce();
    expect(enqueueNotification).toHaveBeenLastCalledWith(expect.objectContaining({ text: 'Assigned: On duty work' }));
});

it('honors Task Reminders off for delegated assignments, revisions, and job-created repeats', async () => {
    const today = new Date('2099-11-18T00:00:00Z');
    const tomorrow = new Date('2099-11-19T00:00:00Z');
    vi.setSystemTime(onDuty);
    const assigner = await createEmployee(scope, 'Muted repeating doer');
    const doer = await createEmployee(scope, 'Muted delegated doer');
    await prisma.employeeSetting.createMany({
        data: [assigner.id, doer.id].map((employee_id) => ({
            employee_id,
            name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS,
            status: false,
        })),
    });

    const { results } = await createTasks(
        assigner.id,
        [
            { name: 'Muted delegated work', planned_at: tomorrow, doer_id: doer.id, priority: 'LOW' },
            {
                name: 'Muted repeating work',
                planned_at: today,
                doer_id: assigner.id,
                priority: 'LOW',
                frequency: 'DAILY',
            },
        ],
        true,
    );
    expect(enqueueNotification).not.toHaveBeenCalled();

    const delegatedId = results[0]!.data.id;
    await prisma.checklistTask.update({ where: { id: delegatedId }, data: { completed_at: today } });
    const revision = await requestRevision(delegatedId, assigner.id);
    expect(revision.task.completed_at).toBeNull();
    expect(enqueueNotification).not.toHaveBeenCalled();

    vi.setSystemTime(tomorrow);
    await runRepeating();
    expect(
        await prisma.checklistTask.findFirst({ where: { repeating_id: results[1]!.data.id, planned_at: tomorrow } }),
    ).not.toBeNull();
    expect(enqueueNotification).not.toHaveBeenCalled();
});
