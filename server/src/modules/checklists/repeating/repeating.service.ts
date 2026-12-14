import { redisRecord } from 'config/redisRecord.config';
import { getCacheRevision, redis, jitter, singleFlight } from 'config/cache.config';
import { err } from 'util/errors.util';
import {
    REDIS_TTL,
    REPEATING_LIST_REVISION_KEY,
    UNPLANNED_LIST_REVISION_KEY,
} from 'modules/checklists/checklists.constants';
import { BLUEPRINT_LIST_KEY, BLUEPRINT_LIST_REVISION_KEY, BLUEPRINT_RULE_KEY } from './repeating.constants';
import {
    fetchFilteredTaskList,
    searchChecklistTasks,
    invalidateEmployeeChecklistSearch,
    invalidateChecklistTasks,
} from 'modules/checklists/checklists.cache';
import {
    findRepeatingTaskIds,
    findBlueprintForMutation,
    updateBlueprintRemarks,
    deleteBlueprintWithTasks,
    findActiveBlueprints,
} from './repeating.model';
import { shapeBlueprint, shapeRepeatingTask } from './repeating.view';
import { lockChecklistDoer, runTransaction } from 'modules/checklists/checklists.model';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from 'modules/checklists/reminder.constants';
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
    fetchFilteredTaskList(
        REPEATING_LIST_REVISION_KEY(employeeId),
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
    await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, employeeId);
        const rule = await findBlueprintForMutation(id, tx);
        if (!rule) throw err('Repeating blueprint no longer exists.', 409);
        if (rule.doer_id !== employeeId) throw err('Only the doer can update recurring task remarks.', 403);
        await updateBlueprintRemarks(id, remarks, tx);
    });

    await Promise.all([
        redis.del(BLUEPRINT_RULE_KEY(id), BLUEPRINT_LIST_REVISION_KEY(employeeId)),
        invalidateEmployeeChecklistSearch(employeeId),
    ]);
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
        redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id), UNPLANNED_LIST_REVISION_KEY(rule.doer_id)),
        redis.del(BLUEPRINT_LIST_REVISION_KEY(rule.doer_id)),
        redis.del(BLUEPRINT_RULE_KEY(rule.id)),
        invalidateEmployeeChecklistSearch(rule.doer_id),
        invalidateAnalyze(rule.doer_id),
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
    ]);

    return { repeating_id: rule.id, doer_id: rule.doer_id };
};

export const fetchBlueprintOptions = async (employeeId: string): Promise<BlueprintListResult> => {
    const revision = await getCacheRevision(BLUEPRINT_LIST_REVISION_KEY(employeeId));
    const cacheKey = BLUEPRINT_LIST_KEY(employeeId, revision);
    const cached = await redisRecord.get(cacheKey);
    if (cached) return JSON.parse(cached) as BlueprintListResult;

    return singleFlight(cacheKey, async () => {
        const result: BlueprintListResult = {};
        for (const row of await findActiveBlueprints(employeeId)) {
            const rule = shapeBlueprint(row);
            (result[rule.frequency] ??= []).push(rule);
        }
        await redisRecord.set(cacheKey, result, jitter(REDIS_TTL));
        return result;
    });
};
