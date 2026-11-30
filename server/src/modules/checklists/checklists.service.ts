import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { notificationSubject } from 'util/notificationSubject.util';
import logger from 'util/logger.util';
import { getDueDates } from 'util/repeating.util';
import { createCalendar, loadSchedule } from 'util/office.util';
import { toZonedUTCDay, isWithinWorkingHours } from 'util/timezone.util';
import { err } from 'util/errors.util';
import {
    UNPLANNED_LIST_REVISION_KEY,
    DELEGATED_LIST_REVISION_KEY,
    REPEATING_LIST_REVISION_KEY,
} from './checklists.constants';
import { taskReminderRecipientWhere } from './reminder.constants';
import { BLUEPRINT_IDS_KEY } from './repeating/repeating.constants';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import {
    runTransaction,
    findTaskBasic,
    findTaskForComplete,
    updateTask,
    updateTaskPlannedAt,
    deleteTask,
    createSingleTask,
} from './checklists.model';
import { cacheTask, dropTaskCache, dropEmployeeCache } from './checklists.cache';
import { shapeCreatedTask } from './checklists.view';
import {
    countActiveBlueprints,
    createBlueprintRule,
    createManyTasksForBlueprint,
    touchBlueprint,
    findTodaysBlueprintTasks,
} from './repeating/repeating.model';
import type { RecurringRow } from './repeating/repeating.model';
import type { CreateItem, PostponeBody } from './checklists.validation';
import type {
    TodayTaskItem,
    CreateOneResult,
    CreateResult,
    CompleteResult,
    PostponeResult,
    WithdrawResult,
} from './checklists.types';

const validatePlannedAt = async (planned_at: Date, doer_id: string): Promise<void> => {
    const today = toZonedUTCDay(new Date());
    const earliest = new Date(today);
    earliest.setUTCDate(earliest.getUTCDate() - 7);
    if (planned_at < earliest) throw err('Date cannot be more than 7 days in the past.', 422);

    const cal = await createCalendar();
    const closedReason = cal.officeCloseReason(planned_at);
    if (closedReason) throw err('Office is closed that day.', 422);
    if (await cal.isOnLeave(doer_id, planned_at)) throw err('Doer is on leave.', 422);

    const isToday = toZonedUTCDay(planned_at).getTime() === today.getTime();
    if (isToday) {
        const schedule = await loadSchedule(doer_id);
        if (schedule?.start_time && schedule.working_hours != null) {
            if (!isWithinWorkingHours(schedule.start_time, schedule.working_hours)) {
                throw err('You are outside duty hours.', 422);
            }
        }
    }
};

const createOne = async (
    tx: Prisma.TransactionClient,
    assignerId: string,
    { name, doer_id, planned_at, frequency, priority }: CreateItem,
    isWrite: boolean,
): Promise<CreateOneResult> => {
    await validatePlannedAt(planned_at, doer_id);

    if (frequency) {
        if (assignerId !== doer_id) throw err('Own recurring tasks only.', 403);

        const blueprintCount = await countActiveBlueprints(doer_id, frequency, tx);
        if (blueprintCount >= 100) throw err('Repeating task limit reached.', 422);

        const rule = await createBlueprintRule(
            {
                doer_id,
                name,
                priority,
                frequency,
                starts_at: planned_at,
            },
            tx,
        );

        const dueDates = getDueDates(rule.starts_at, rule.frequency, null);
        let todayTasks: TodayTaskItem[] = [];
        if (dueDates.length > 0) {
            await createManyTasksForBlueprint(
                dueDates.map((d) => ({
                    assigner_id: assignerId,
                    doer_id,
                    repeating_id: rule.id,
                    name: rule.name,
                    priority,
                    planned_at: d,
                })),
                tx,
            );
            await touchBlueprint(rule.id, tx);

            const todayUTC = toZonedUTCDay(new Date());
            if (dueDates.some((d) => d.getTime() === todayUTC.getTime())) {
                const rows = await findTodaysBlueprintTasks(rule.id, todayUTC, tx);
                todayTasks = rows.map((t) => ({
                    id: t.id,
                    repeating_id: rule.id,
                    frequency: rule.frequency,
                    name: t.name,
                    priority: t.priority,
                    planned_at: t.planned_at,
                    assigner_id: t.assigner_id,
                    doer_id: t.doer_id,
                }));
            }
        }

        return {
            type: 'recurring',
            data: rule,
            todayTasks,
            invalidate: { repeating: assignerId, blueprint: { doer: assignerId, frequency } },
            analyzeDoerId: dueDates.length > 0 ? doer_id : null,
        };
    }

    if (assignerId !== doer_id && !isWrite) throw err('Only your own tasks allowed.', 403);

    const task = await createSingleTask(
        {
            assigner_id: assignerId,
            doer_id,
            name,
            priority,
            planned_at,
        },
        tx,
    );

    return {
        type: 'task',
        data: shapeCreatedTask(task),
        invalidate: {
            unplanned: doer_id,
            delegated: assignerId !== doer_id ? assignerId : null,
            employees: assignerId !== doer_id ? [doer_id, assignerId] : [doer_id],
        },
        analyzeDoerId: doer_id,
    };
};

const notifyAssignedTasks = async (assignerId: string, results: CreateOneResult[]): Promise<void> => {
    const assignments = results.flatMap((result) =>
        result.type === 'task' && result.data.doer_id !== assignerId ? [result.data] : [],
    );
    if (assignments.length === 0) return;

    const recipients = await prisma.employee.findMany({
        where: { ...taskReminderRecipientWhere, id: { in: [...new Set(assignments.map((task) => task.doer_id))] } },
        select: { id: true, phone_code: true, phone: true, email: true },
    });
    const recipientsById = new Map(recipients.map((recipient) => [recipient.id, recipient]));
    await Promise.all(
        assignments.map(async (task) => {
            const recipient = recipientsById.get(task.doer_id);
            if (!recipient) return;

            await enqueueNotification({
                text: `Assigned: ${task.name}`,
                subject: notificationSubject('Task Assigned'),
                phone: toWhatsappNumber(recipient.phone_code, recipient.phone),
                email: recipient.email || undefined,
                expiresInSeconds: 60 * 60,
                wakeImmediately: true,
            });
        }),
    );
};

export const createTasks = async (assignerId: string, items: CreateItem[], isWrite: boolean): Promise<CreateResult> => {
    const results: CreateOneResult[] = [];
    await runTransaction(async (tx) => {
        for (const item of items) {
            results.push(await createOne(tx, assignerId, item, isWrite));
        }
    });

    const repeatingIds = new Set<string>();
    const blueprintKeys = new Map<string, { doer: string; frequency: RecurringRow['frequency'] }>();
    const unplannedIds = new Set<string>();
    const delegatedIds = new Set<string>();
    const employeeIds = new Set<string>();
    const analyzeEmployeeIds = new Set<string>();

    for (const r of results) {
        if (r.type === 'recurring') {
            repeatingIds.add(r.invalidate.repeating);
            blueprintKeys.set(
                `${r.invalidate.blueprint.doer}:${r.invalidate.blueprint.frequency}`,
                r.invalidate.blueprint,
            );
        } else {
            unplannedIds.add(r.invalidate.unplanned);
            if (r.invalidate.delegated) {
                delegatedIds.add(r.invalidate.delegated);
                analyzeEmployeeIds.add(r.invalidate.delegated);
            }
            r.invalidate.employees.forEach((id) => employeeIds.add(id));
        }
        if (r.analyzeDoerId) analyzeEmployeeIds.add(r.analyzeDoerId);
    }

    await Promise.all([
        ...[...repeatingIds].map((id) => redis.del(REPEATING_LIST_REVISION_KEY(id))),
        ...[...blueprintKeys.values()].map(({ doer, frequency }) => redis.del(BLUEPRINT_IDS_KEY(doer, frequency))),
        ...[...unplannedIds].map((id) => redis.del(UNPLANNED_LIST_REVISION_KEY(id))),
        ...[...delegatedIds].map((id) => redis.del(DELEGATED_LIST_REVISION_KEY(id))),
        ...[...employeeIds].map((id) => dropEmployeeCache(id)),
        ...[...analyzeEmployeeIds].map((id) => invalidateAnalyze(id)),
    ]);

    await notifyAssignedTasks(assignerId, results).catch((error: Error) => {
        logger.error(`[Checklists] Failed to notify assigned doers: ${error.message}`);
    });

    return { results, analyzeEmployeeIds: [...analyzeEmployeeIds] };
};

export const completeTask = async (id: string, employeeId: string): Promise<CompleteResult> => {
    const task = await findTaskForComplete(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.doer_id !== employeeId) throw err('Only doer can complete.', 403);
    if (task.verified_at) throw err('Task is already verified.', 409);
    if (task.completed_at) throw err('Task is already completed.', 409);

    const now = new Date();
    const isSelf = task.assigner_id === task.doer_id;
    const count = await updateTask(
        id,
        { completed_at: now, ...(isSelf && { verified_at: now }) },
        { completed_at: null, verified_at: null },
    );
    if (count === 0) throw err('Task has already been resolved.', 409);

    await Promise.all([
        redis.del(UNPLANNED_LIST_REVISION_KEY(employeeId)),
        ...(task.repeating_id ? [redis.del(REPEATING_LIST_REVISION_KEY(employeeId))] : []),
        dropTaskCache(task.assigner_id, employeeId, id),
        dropEmployeeCache(employeeId),
        ...(task.assigner_id !== employeeId ? [dropEmployeeCache(task.assigner_id)] : []),
        invalidateAnalyze(employeeId),
        ...(!isSelf ? [invalidateAnalyze(task.assigner_id)] : []),
    ]);

    return { assigner_id: task.assigner_id, doer_id: employeeId, isSelf };
};

const dropAssignedTaskCaches = (
    task: { assigner_id: string; doer_id: string; repeating_id: string | null },
    employeeId: string,
    id: string,
) =>
    Promise.all([
        redis.del(UNPLANNED_LIST_REVISION_KEY(task.doer_id)),
        redis.del(DELEGATED_LIST_REVISION_KEY(employeeId)),
        ...(task.repeating_id ? [redis.del(REPEATING_LIST_REVISION_KEY(task.doer_id))] : []),
        dropTaskCache(task.assigner_id, task.doer_id, id),
        dropEmployeeCache(task.doer_id),
        dropEmployeeCache(employeeId),
        invalidateAnalyze(task.doer_id),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

export const postponeTask = async (
    id: string,
    employeeId: string,
    planned_at: PostponeBody['planned_at'],
): Promise<PostponeResult> => {
    const task = await findTaskBasic(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can postpone.', 403);

    if (task.completed_at) throw err('Cannot postpone completed task.', 409);
    if (task.verified_at) throw err('Cannot postpone verified task.', 409);

    const day = toZonedUTCDay(planned_at);
    const today = toZonedUTCDay(new Date());
    const lastDay = new Date(today);
    lastDay.setUTCDate(lastDay.getUTCDate() + 7);
    if (day <= today || day > lastDay || day <= task.planned_at) {
        throw err('Choose a later date within the next 7 days.', 422);
    }
    await validatePlannedAt(planned_at, task.doer_id);

    const count = await updateTaskPlannedAt(id, day, {
        completed_at: null,
        verified_at: null,
        planned_at: task.planned_at,
    });
    if (count === 0) throw err('Task has changed. Please try again.', 409);

    await dropAssignedTaskCaches(task, employeeId, id);

    return { assigner_id: task.assigner_id, doer_id: task.doer_id, planned_at: day };
};

export const withdrawTask = async (id: string, employeeId: string): Promise<WithdrawResult> => {
    const task = await findTaskBasic(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can withdraw.', 403);
    if (task.completed_at) throw err('Cannot withdraw completed task.', 409);
    if (task.verified_at) throw err('Cannot withdraw verified task.', 409);

    const count = await deleteTask(id, { completed_at: null, verified_at: null });
    if (count === 0) throw err('Task is already finished.', 409);

    await dropAssignedTaskCaches(task, employeeId, id);

    return { assigner_id: task.assigner_id, doer_id: task.doer_id };
};
