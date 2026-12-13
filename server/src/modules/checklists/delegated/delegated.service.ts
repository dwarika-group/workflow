import { toZonedUTCDay } from 'util/timezone.util';
import { redis } from 'config/cache.config';
import { err } from 'util/errors.util';
import { UNPLANNED_LIST_REVISION_KEY, DELEGATED_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import {
    fetchFilteredTaskList,
    searchChecklistTasks,
    invalidateChecklistTasks,
    invalidateEmployeeChecklistSearch,
    refreshTaskCache,
} from 'modules/checklists/checklists.cache';
import { findTaskById, findTaskBasic, updateTask } from 'modules/checklists/checklists.model';
import { findDelegatedTaskIds } from './delegated.model';
import { shapeDelegated } from './delegated.view';
import { shapeUnplanned } from 'modules/checklists/unplanned/unplanned.view';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
import { notifyChecklistTasks } from 'modules/checklists/checklists.notify';
import type {
    DelegatedListResult,
    DelegatedSearchResult,
    SearchQuery,
    VerifyResult,
    RevisionResult,
} from './delegated.types';

export const fetchDelegated = (
    employeeId: string,
    page = 1,
    order: SearchQuery['order'] = 'OLDEST',
): Promise<DelegatedListResult> =>
    fetchFilteredTaskList(
        DELEGATED_LIST_REVISION_KEY(employeeId),
        page,
        order,
        () => findDelegatedTaskIds(employeeId, order),
        shapeDelegated,
    );

export const searchDelegated = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    taskId?: string,
): Promise<DelegatedSearchResult> =>
    searchChecklistTasks(employeeId, 'delegated', q, page, order, shapeDelegated, taskId);

export const verifyTask = async (id: string, employeeId: string): Promise<VerifyResult> => {
    const task = await findTaskBasic(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can verify.', 403);
    if (task.assigner_id === task.doer_id || task.repeating_id) throw err('Only delegated tasks can be verified.', 409);
    if (task.verified_at) throw err('Task is already verified.', 409);

    const now = new Date();
    const count = await updateTask(
        id,
        { verified_at: now, completed_at: task.completed_at ?? now },
        { verified_at: null },
    );
    if (count === 0) throw err('Task is already verified.', 409);

    await Promise.all([
        redis.del(DELEGATED_LIST_REVISION_KEY(employeeId)),
        redis.del(UNPLANNED_LIST_REVISION_KEY(task.doer_id)),
        invalidateChecklistTasks([id]),
        invalidateEmployeeChecklistSearch(employeeId),
        invalidateEmployeeChecklistSearch(task.doer_id),
        invalidateAnalyze(task.doer_id),
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(task.doer_id)),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

    await refreshTaskCache(id);
    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        completed_at: task.completed_at ?? now,
        verified_at: now,
    };
};

export const requestRevision = async (
    id: string,
    employeeId: string,
    remarks?: string | null,
): Promise<RevisionResult> => {
    const task = await findTaskById(id);

    if (!task) throw err('Task could not be found.', 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can revise.', 403);
    if (task.assigner_id === task.doer_id || task.repeating_id) throw err('Only delegated tasks can be revised.', 409);
    if (!task.completed_at) throw err('Task not completed yet.', 409);
    if (task.verified_at) throw err('Cannot revise verified task.', 409);
    if (task.planned_at < toZonedUTCDay(new Date())) throw err('Cannot revise a past task.', 409);

    const count = await updateTask(
        id,
        { completed_at: null, ...(remarks !== undefined && { remarks }) },
        { completed_at: { not: null }, verified_at: null },
    );
    if (count === 0) throw err('Task no longer awaits verification.', 409);

    await Promise.all([
        redis.del(UNPLANNED_LIST_REVISION_KEY(task.doer_id)),
        invalidateChecklistTasks([id]),
        invalidateEmployeeChecklistSearch(task.doer_id),
        invalidateEmployeeChecklistSearch(employeeId),
        invalidateAnalyze(task.doer_id),
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(task.doer_id)),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

    await notifyChecklistTasks([task], 'Revision');

    const savedRemarks = (await refreshTaskCache(id))?.remarks ?? null;
    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        remarks: savedRemarks,
        task: shapeUnplanned({ ...task, completed_at: null, remarks: savedRemarks }),
    };
};
