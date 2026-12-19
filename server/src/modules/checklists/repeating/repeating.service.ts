import { err } from 'util/errors.util';
import {
    invalidateBlueprintItems,
    invalidateBlueprintList,
    loadBlueprintOptions,
    refreshBlueprintCache,
} from './repeating.cache';
import {
    fetchChecklistList,
    searchChecklistTasks,
    invalidateChecklistList,
    invalidateEmployeeChecklistSearch,
    invalidateChecklistTasks,
} from 'modules/checklists/checklists.cache';
import {
    findRepeatingTaskIds,
    findBlueprintForMutation,
    updateBlueprintRemarks,
    deleteBlueprintWithTasks,
} from './repeating.model';
import { shapeBlueprint, shapeRepeatingTask } from './repeating.view';
import { lockChecklistDoer, runTransaction } from 'modules/checklists/checklists.model';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import type {
    RepeatingListResult,
    RepeatingSearchResult,
    SearchQuery,
    DiscontinueResult,
    BlueprintListResult,
} from './repeating.types';

export const fetchRepeating = (
    employeeId: string,
    page = 1,
    order: SearchQuery['order'] = 'OLDEST',
): Promise<RepeatingListResult> =>
    fetchChecklistList(
        'repeating',
        employeeId,
        page,
        order,
        () => findRepeatingTaskIds(employeeId, order),
        shapeRepeatingTask,
    );

export const searchRepeating = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    taskId?: string,
): Promise<RepeatingSearchResult> =>
    searchChecklistTasks(employeeId, 'repeating', q, page, order, shapeRepeatingTask, taskId);

export const updateRepeatingRemarks = async (id: string, employeeId: string, remarks: string) => {
    const rule = await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, employeeId);
        const rule = await findBlueprintForMutation(id, tx);
        if (!rule) throw err('Repeating blueprint no longer exists.', 404);
        if (rule.doer_id !== employeeId) throw err('Only the doer can update recurring task remarks.', 403);
        return updateBlueprintRemarks(id, remarks, tx);
    });

    await Promise.all([refreshBlueprintCache(id), invalidateEmployeeChecklistSearch(employeeId)]);
    return shapeBlueprint(rule);
};

export const endRepeating = async (id: string, employeeId: string): Promise<DiscontinueResult | null> => {
    const result = await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, employeeId);
        const rule = await findBlueprintForMutation(id, tx);
        if (!rule) return null;
        if (rule.doer_id !== employeeId) throw err('Only the doer can discontinue.', 403);
        const taskIds = await deleteBlueprintWithTasks(rule.id, rule.remarks, tx);
        return { rule, taskIds };
    });

    if (!result) return null;
    const { rule, taskIds } = result;
    await invalidateChecklistTasks(taskIds);
    await Promise.all([
        invalidateChecklistList('repeating', rule.doer_id),
        invalidateChecklistList('unplanned', rule.doer_id),
        invalidateBlueprintList([rule.doer_id]),
        invalidateBlueprintItems([rule.id]),
        invalidateEmployeeChecklistSearch(rule.doer_id),
        invalidateAnalyze(rule.doer_id),
    ]);

    return { repeating_id: rule.id, doer_id: rule.doer_id };
};

export const fetchBlueprintOptions = async (employeeId: string): Promise<BlueprintListResult> => {
    const result: BlueprintListResult = {};
    for (const rule of await loadBlueprintOptions(employeeId)) {
        (result[rule.frequency] ??= []).push(rule);
    }
    return result;
};
