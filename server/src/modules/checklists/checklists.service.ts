import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { notifyChecklistTasks } from './checklists.notify';
import { createCalendar, loadSchedule } from 'util/office.util';
import {
    fromZonedWallClock,
    isInPlanningDateRange,
    isWithinWorkingHours,
    PLANNING_DATE_RANGE_MESSAGE,
    toZonedUTCDay,
} from 'util/timezone.util';
import { err } from 'util/errors.util';
import {
    UNPLANNED_LIST_REVISION_KEY,
    DELEGATED_LIST_REVISION_KEY,
    REPEATING_LIST_REVISION_KEY,
} from './checklists.constants';
import { REMINDER_CHECKLIST_TASKS_REVISION } from './reminder.constants';
import { BLUEPRINT_IDS_KEY, BLUEPRINT_RULE_KEY } from './repeating/repeating.constants';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import {
    runTransaction,
    findTaskBasic,
    findTaskForComplete,
    updateTask,
    findMatchingTask,
    findMatchingTaskDates,
    lockChecklistDoer,
    deleteTask,
    createSingleTask,
} from './checklists.model';
import { dropTaskCache, dropEmployeeCache, fetchCachedBackfill, refreshTaskCache } from './checklists.cache';
import { updateBlueprintRemarks } from './repeating/repeating.model';
import { shapeCreatedTask } from './checklists.view';
import {
    countActiveBlueprints,
    createBlueprintRule,
    createManyTasksForBlueprint,
    findCreatedBlueprintTasks,
} from './repeating/repeating.model';
import { planRepeatingOccurrences } from './repeating/repeating.schedule';
import type { RecurringRow } from './repeating/repeating.model';
import type { CreateItem, PostponeBody } from './checklists.validation';
import type {
    CreatedRepeatingTaskItem,
    CreateOneResult,
    CreateResult,
    CompleteResult,
    PostponeResult,
    WithdrawResult,
} from './checklists.types';

const validatePlannedAt = async (
    planned_at: Date,
    doer_id: string,
    assignerId: string,
    cal: Awaited<ReturnType<typeof createCalendar>>,
): Promise<boolean> => {
    const today = toZonedUTCDay(new Date());
    const day = toZonedUTCDay(planned_at);
    if (!isInPlanningDateRange(day, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);
    const closedReason = cal.officeCloseReason(planned_at);
    if (closedReason) throw err('Office is closed that day.', 422);
    if (await cal.isOnLeave(doer_id, planned_at)) throw err('Doer is on leave.', 422);

    if (day < today) return true;

    if (day.getTime() === today.getTime() && assignerId !== doer_id) {
        const schedule = await loadSchedule(doer_id);
        if (schedule?.start_time && schedule.working_hours != null) {
            if (!isWithinWorkingHours(schedule.start_time, schedule.working_hours)) {
                throw err('You are outside duty hours.', 422);
            }
        }
    }
    return false;
};

type RepeatingCreateItem = CreateItem & { frequency: RecurringRow['frequency'] };
type ChecklistCalendar = Awaited<ReturnType<typeof createCalendar>>;

const dateKey = (date: Date) => date.toISOString().slice(0, 10);

const buildRepeatingPlan = async (
    client: Prisma.TransactionClient,
    assignerId: string,
    { name, doer_id, planned_at, frequency }: RepeatingCreateItem,
    calendar: ChecklistCalendar,
    today: Date,
) => {
    if (assignerId !== doer_id) throw err('Own recurring tasks only.', 403);
    const starts_at = toZonedUTCDay(planned_at);
    if (!isInPlanningDateRange(starts_at, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);
    if (starts_at >= today) await validatePlannedAt(planned_at, doer_id, assignerId, calendar);

    const { dates, resumeFrom } = await planRepeatingOccurrences(calendar, { starts_at, doer_id, frequency }, today);
    const occupied = dates.length ? await findMatchingTaskDates(client, doer_id, name, dates) : [];
    const occupiedDates = new Set(occupied.map(({ planned_at }) => planned_at.getTime()));
    return { starts_at, resumeFrom, dates: dates.filter((date) => !occupiedDates.has(date.getTime())) };
};

export const previewRepeatingBackfill = async (assignerId: string, items: RepeatingCreateItem[]) => {
    const today = toZonedUTCDay(new Date());
    if (items.some(({ planned_at }) => toZonedUTCDay(planned_at) >= today)) {
        throw err('Backfill preview requires a past repeating task start date.', 422);
    }
    return fetchCachedBackfill(assignerId, dateKey(today), items, async () => {
        const calendar = await createCalendar();
        const reserved = new Set<string>();
        const schedules: string[][] = [];
        for (const item of items) {
            const { dates } = await buildRepeatingPlan(prisma, assignerId, item, calendar, today);
            schedules.push(
                dates.map(dateKey).filter((date) => {
                    const key = `${item.name.toLowerCase()}:${date}`;
                    if (reserved.has(key)) return false;
                    reserved.add(key);
                    return true;
                }),
            );
        }
        return schedules;
    });
};

const createOne = async (
    tx: Prisma.TransactionClient,
    assignerId: string,
    item: CreateItem,
    calendar: ChecklistCalendar,
    today: Date,
): Promise<CreateOneResult> => {
    const { name, doer_id, planned_at, frequency, priority, backfill_dates } = item;
    const settledFields = (date: Date) => ({ completed_at: date, verified_at: date });

    if (frequency) {
        const {
            starts_at,
            resumeFrom,
            dates: availableDates,
        } = await buildRepeatingPlan(tx, assignerId, { ...item, frequency }, calendar, today);
        if (starts_at < today) {
            const expected = availableDates.map(dateKey).sort();
            const submitted = backfill_dates && [...backfill_dates].sort();
            if (
                !submitted ||
                submitted.length !== expected.length ||
                expected.some((date, index) => submitted[index] !== date)
            ) {
                throw err('Submit all available repeating task dates from the start date through today.', 422);
            }
        } else if (backfill_dates !== undefined) {
            throw err('Backfill dates require a past repeating task start date.', 422);
        }

        const blueprintCount = await countActiveBlueprints(doer_id, frequency, tx);
        if (blueprintCount >= 100) throw err('Repeating task limit reached.', 422);

        const rule = await createBlueprintRule(
            { doer_id, name, priority, frequency, starts_at, executed_at: resumeFrom ?? new Date() },
            tx,
        );
        let createdTasks: CreatedRepeatingTaskItem[] = [];
        if (availableDates.length > 0) {
            await createManyTasksForBlueprint(
                availableDates.map((d) => ({
                    assigner_id: assignerId,
                    doer_id,
                    repeating_id: rule.id,
                    name: rule.name,
                    priority,
                    planned_at: d,
                    ...(d < today ? settledFields(d) : {}),
                })),
                tx,
            );

            const rows = await findCreatedBlueprintTasks(rule.id, availableDates, tx);
            createdTasks = rows.map((task) => ({
                ...shapeCreatedTask(task),
                repeating_id: rule.id,
                frequency: rule.frequency,
            }));
        }

        return {
            type: 'recurring',
            data: rule,
            createdTasks,
            invalidate: { repeating: assignerId, blueprint: { doer: assignerId, frequency } },
            analyzeDoerId: availableDates.length > 0 ? doer_id : null,
        };
    }

    if (backfill_dates !== undefined) throw err('Backfill dates require a repeating task.', 422);
    const backdated = await validatePlannedAt(planned_at, doer_id, assignerId, calendar);
    const plannedDate = toZonedUTCDay(planned_at);
    if (await findMatchingTask(tx, doer_id, name, plannedDate)) {
        throw err('A task with this name already exists for the doer on this date.', 409);
    }

    const task = await createSingleTask(
        {
            assigner_id: assignerId,
            doer_id,
            name,
            priority,
            planned_at: plannedDate,
            ...(backdated ? settledFields(plannedDate) : {}),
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

export const createTasks = async (assignerId: string, items: CreateItem[], isWrite: boolean): Promise<CreateResult> => {
    if (!isWrite && items.some((item) => item.doer_id !== assignerId)) {
        throw err('Only your own tasks allowed.', 403);
    }
    const doerIds = [...new Set(items.map((item) => item.doer_id))].sort();
    const today = toZonedUTCDay(new Date());
    const results: CreateOneResult[] = [];
    const calendar = await createCalendar();
    await runTransaction(async (tx) => {
        for (const doerId of doerIds) await lockChecklistDoer(tx, doerId);
        const activeDoers = await tx.employee.count({ where: { id: { in: doerIds }, deleted_at: null } });
        if (activeDoers !== doerIds.length) throw err('Choose an active doer.', 422);

        for (const item of items) {
            results.push(await createOne(tx, assignerId, item, calendar, today));
        }
    });

    const repeatingIds = new Set<string>();
    const blueprintKeys = new Map<string, { doer: string; frequency: RecurringRow['frequency'] }>();
    const unplannedIds = new Set<string>();
    const delegatedIds = new Set<string>();
    const employeeIds = new Set<string>();
    const analyzeEmployeeIds = new Set<string>();
    const reminderDoerIds = new Set<string>();

    for (const r of results) {
        if (r.type === 'recurring') {
            repeatingIds.add(r.invalidate.repeating);
            employeeIds.add(r.invalidate.repeating);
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
        if (r.analyzeDoerId) {
            analyzeEmployeeIds.add(r.analyzeDoerId);
            reminderDoerIds.add(r.analyzeDoerId);
        }
    }

    await Promise.all([
        ...[...repeatingIds].map((id) => redis.del(REPEATING_LIST_REVISION_KEY(id))),
        ...[...blueprintKeys.values()].map(({ doer, frequency }) => redis.del(BLUEPRINT_IDS_KEY(doer, frequency))),
        ...[...unplannedIds].map((id) => redis.del(UNPLANNED_LIST_REVISION_KEY(id))),
        ...[...delegatedIds].map((id) => redis.del(DELEGATED_LIST_REVISION_KEY(id))),
        ...[...employeeIds].map((id) => dropEmployeeCache(id)),
        ...[...analyzeEmployeeIds].map((id) => invalidateAnalyze(id)),
        reminderDoerIds.size > 0
            ? redis.del(...[...reminderDoerIds].map(REMINDER_CHECKLIST_TASKS_REVISION))
            : Promise.resolve(),
    ]);

    await notifyChecklistTasks(
        results.flatMap((result) =>
            result.type === 'task' && !result.data.completed_at && result.data.doer_id !== assignerId
                ? [result.data]
                : [],
        ),
    );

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
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(employeeId)),
        ...(!isSelf ? [invalidateAnalyze(task.assigner_id)] : []),
    ]);

    await refreshTaskCache(id);
    return { assigner_id: task.assigner_id, doer_id: employeeId, isSelf, completed_at: now };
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
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(task.doer_id)),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

export const updateTaskRemarks = async (id: string, employeeId: string, remarks: string) => {
    const { task, blueprint } = await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, employeeId);
        const task = await findTaskBasic(id, tx);
        if (!task) throw err('Task could not be found.', 404);
        if (employeeId !== task.assigner_id && employeeId !== task.doer_id) {
            throw err('Only the assigner or doer can update remarks.', 403);
        }

        if (task.repeating_id) {
            return { task, blueprint: await updateBlueprintRemarks(task.repeating_id, remarks, tx) };
        }

        const count = await updateTask(id, { remarks }, {}, tx);
        if (!count) throw err('Task has changed. Please try again.', 409);
        return { task, blueprint: null };
    });

    if (blueprint) await redis.del(BLUEPRINT_RULE_KEY(blueprint.id));
    else await refreshTaskCache(id);
    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        repeating_id: task.repeating_id,
        remarks,
    };
};

export const postponeTask = async (
    id: string,
    employeeId: string,
    planned_at: PostponeBody['planned_at'],
    remarks?: PostponeBody['remarks'],
): Promise<PostponeResult> => {
    const task = await findTaskBasic(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can postpone.', 403);
    if (task.repeating_id) throw err('Repeating tasks cannot be postponed.', 409);

    if (task.completed_at) throw err('Cannot postpone completed task.', 409);
    if (task.verified_at) throw err('Cannot postpone verified task.', 409);

    const day = toZonedUTCDay(planned_at);
    const today = toZonedUTCDay(new Date());
    const overdue = task.planned_at < today;
    const lastDay = new Date(today);
    lastDay.setUTCDate(lastDay.getUTCDate() + (overdue ? 6 : 7));
    if (
        day > lastDay ||
        day.getTime() === task.planned_at.getTime() ||
        (!overdue && (day <= today || day <= task.planned_at))
    ) {
        throw err('Choose an available date within the postpone window.', 422);
    }
    const calendar = await createCalendar();
    if (calendar.officeCloseReason(planned_at)) throw err('Office is closed that day.', 422);
    if (await calendar.isOnLeave(task.doer_id, planned_at)) throw err('Doer is on leave.', 422);

    const count = await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, task.doer_id);
        if (await findMatchingTask(tx, task.doer_id, task.name, day)) {
            throw err('A task with this name already exists for the doer on this date.', 409);
        }

        return updateTask(
            id,
            { planned_at: day, ...(remarks !== undefined && { remarks }) },
            {
                completed_at: null,
                verified_at: null,
                planned_at: task.planned_at,
            },
            tx,
        );
    });
    if (count === 0) throw err('Task has changed. Please try again.', 409);

    await dropAssignedTaskCaches(task, employeeId, id);
    const saved = await refreshTaskCache(id);

    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        planned_at: day,
        ...(remarks !== undefined && { remarks: saved?.remarks ?? null }),
    };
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
