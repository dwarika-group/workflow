import { toZonedUTCDay } from 'util/timezone.util';
import { err } from 'util/errors.util';
import {
    fetchChecklistList,
    searchChecklistTasks,
    invalidateChecklistList,
    invalidateChecklistTasks,
    invalidateEmployeeChecklistSearch,
    refreshTaskRecord,
} from 'modules/checklists/checklists.cache';
import { TASK_GONE, taskConflict } from 'modules/checklists/checklists.service';
import { findTaskById, findTaskBasic, updateTask } from 'modules/checklists/checklists.model';
import { findDelegatedTaskIds } from './delegated.model';
import { shapeDelegated } from './delegated.view';
import { shapeUnplanned } from 'modules/checklists/unplanned/unplanned.view';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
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
    fetchChecklistList(
        'delegated',
        employeeId,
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

    if (!task) throw err(TASK_GONE, 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can verify.', 403);
    if (task.assigner_id === task.doer_id || task.repeating_id) throw err('Only delegated tasks can be verified.', 409);
    if (task.verified_at) throw await taskConflict(id, 'Task is already verified.');

    const now = new Date();
    const count = await updateTask(
        id,
        { verified_at: now, completed_at: task.completed_at ?? now },
        { verified_at: null },
    );
    if (count === 0) throw await taskConflict(id, 'Task is already verified.');

    await Promise.all([
        invalidateChecklistList('delegated', employeeId),
        invalidateChecklistList('unplanned', task.doer_id),
        invalidateChecklistTasks([id]),
        invalidateEmployeeChecklistSearch(employeeId),
        invalidateEmployeeChecklistSearch(task.doer_id),
        invalidateAnalyze(task.doer_id),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

    const record = await refreshTaskRecord(id);
    if (!record) throw err(TASK_GONE, 404);
    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        completed_at: task.completed_at ?? now,
        verified_at: now,
        record,
    };
};

export const requestRevision = async (
    id: string,
    employeeId: string,
    remarks?: string | null,
): Promise<RevisionResult> => {
    const task = await findTaskById(id);

    if (!task) throw err(TASK_GONE, 404);
    if (task.assigner_id !== employeeId) throw err('Only assigner can revise.', 403);
    if (task.assigner_id === task.doer_id || task.repeating_id) throw err('Only delegated tasks can be revised.', 409);
    if (!task.completed_at && !task.verified_at) throw await taskConflict(id, 'Task not completed yet.');
    if (task.verified_at) throw err('Cannot revise verified task.', 409);
    if (task.planned_at < toZonedUTCDay(new Date())) throw err('Cannot revise a past task.', 409);

    const count = await updateTask(
        id,
        { completed_at: null, ...(remarks !== undefined && { remarks }) },
        { completed_at: { not: null }, verified_at: null },
    );
    if (count === 0) {
        const current = await findTaskBasic(id);
        if (!current) throw err(TASK_GONE, 404);
        if (!current.completed_at && !current.verified_at) throw await taskConflict(id, 'Task not completed yet.');
        throw err('Task no longer awaits verification.', 409);
    }

    await Promise.all([
        invalidateChecklistList('unplanned', task.doer_id),
        invalidateChecklistTasks([id]),
        invalidateEmployeeChecklistSearch(task.doer_id),
        invalidateEmployeeChecklistSearch(employeeId),
        invalidateAnalyze(task.doer_id),
        ...(employeeId !== task.doer_id ? [invalidateAnalyze(employeeId)] : []),
    ]);

    await notifyChecklistTasks([task], 'Revision');

    const record = await refreshTaskRecord(id);
    if (!record) throw err(TASK_GONE, 404);
    const savedRemarks = record.remarks ?? null;
    return {
        assigner_id: task.assigner_id,
        doer_id: task.doer_id,
        remarks: savedRemarks,
        task: shapeUnplanned({ ...task, completed_at: null, remarks: savedRemarks }),
        record,
    };
};
