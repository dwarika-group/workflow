import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, singleFlight } from 'config/cache.config';
import { err } from 'util/errors.util';
import {
    REDIS_TTL,
    REPEATING_LIST_REVISION_KEY,
    UNPLANNED_LIST_REVISION_KEY,
} from 'modules/checklists/checklists.constants';
import { BLUEPRINT_IDS_KEY, BLUEPRINT_RULE_KEY } from './repeating.constants';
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
import type { RecurringRow } from './repeating.model';
import { cacheBlueprint, getCachedBlueprints } from './repeating.cache';
import { shapeRepeatingTask } from './repeating.view';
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
        if (!rule) throw err('Recurring task not found.', 404);
        if (rule.doer_id !== employeeId) throw err('Only the doer can update recurring task remarks.', 403);
        await updateBlueprintRemarks(id, remarks, tx);
    });

    await Promise.all([redis.del(BLUEPRINT_RULE_KEY(id)), invalidateEmployeeChecklistSearch(employeeId)]);
};

export const endRepeating = async (id: string, employeeId: string): Promise<DiscontinueResult> => {
    const { rule, taskIds } = await runTransaction(async (tx) => {
        await lockChecklistDoer(tx, employeeId);
        const rule = await findBlueprintForMutation(id, tx);
        if (!rule) throw err('Recurring task not found.', 404);
        if (rule.doer_id !== employeeId) throw err('Only the doer can discontinue.', 403);
        const taskIds = await deleteBlueprintWithTasks(rule.id, rule.remarks, tx);
        return { rule, taskIds };
    });

    await invalidateChecklistTasks(taskIds);
    await Promise.all([
        redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id), UNPLANNED_LIST_REVISION_KEY(rule.doer_id)),
        redis.del(BLUEPRINT_IDS_KEY(rule.doer_id, rule.frequency)),
        redis.del(BLUEPRINT_RULE_KEY(rule.id)),
        invalidateEmployeeChecklistSearch(rule.doer_id),
        invalidateAnalyze(rule.doer_id),
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
    ]);

    return { repeating_id: rule.id, doer_id: rule.doer_id };
};

export const fetchBlueprintOptions = async (
    employeeId: string,
    frequency: RecurringRow['frequency'],
): Promise<BlueprintListResult> => {
    const cacheKey = BLUEPRINT_IDS_KEY(employeeId, frequency);
    let ids: string[];
    const cachedIds = await redisRecord.get(cacheKey);

    if (cachedIds) {
        ids = JSON.parse(cachedIds) as string[];
    } else {
        ids = await singleFlight(cacheKey, async () => {
            const all = await findActiveBlueprints(employeeId, frequency);
            const idsArr = all.map((r) => r.id);
            await Promise.all([redisRecord.set(cacheKey, idsArr, jitter(REDIS_TTL)), ...all.map(cacheBlueprint)]);
            return idsArr;
        });
    }

    return { rules: await getCachedBlueprints(ids) };
};
