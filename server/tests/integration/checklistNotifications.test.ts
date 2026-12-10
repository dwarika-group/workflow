import { afterEach, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { enqueueNotification } from 'util/notification.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { createTasks } from 'modules/checklists/checklists.service';
import { requestRevision } from 'modules/checklists/delegated/delegated.service';
import { run as runRepeating } from 'modules/checklists/repeating/repeating.job';
import { createEmployee, createScope } from '../fixtures';

vi.mock('util/notification.util', async (importOriginal) => ({
    ...(await importOriginal<typeof import('util/notification.util')>()),
    enqueueNotification: vi.fn().mockResolvedValue(undefined),
}));

const scope = createScope();
afterEach(async () => {
    vi.useRealTimers();
    vi.clearAllMocks();
    await prisma.checklistTask.deleteMany({ where: { doer_id: { in: scope.employeeIds } } });
    await prisma.checklistTaskRepeating.deleteMany({ where: { doer_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope.employeeIds.length = 0;
});

it('notifies delegated doers and job-created repeating tasks, and uses the revision subject and text', async () => {
    const today = new Date('2099-11-18T00:00:00Z');
    const tomorrow = new Date('2099-11-19T00:00:00Z');
    const yesterday = new Date('2099-11-17T00:00:00Z');
    vi.setSystemTime(today);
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

    vi.setSystemTime(tomorrow);
    await runRepeating();
    expect(enqueueNotification).toHaveBeenCalledTimes(3);
    expect(enqueueNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({
            text: 'Assigned: Daily scheduled work',
            subject: expect.stringContaining('Task Assigned'),
        }),
    );
});

it('honors Task Reminders off for delegated assignments, revisions, and job-created repeats', async () => {
    const today = new Date('2099-11-18T00:00:00Z');
    const tomorrow = new Date('2099-11-19T00:00:00Z');
    vi.setSystemTime(today);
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
