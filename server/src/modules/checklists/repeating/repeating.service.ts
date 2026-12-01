import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, singleFlight } from 'config/cache.config';
import { buildYearWhere } from 'util/search.util';
import { err } from 'util/errors.util';
import {
    REDIS_TTL,
    REPEATING_LIST_REVISION_KEY,
    UNPLANNED_LIST_REVISION_KEY,
} from 'modules/checklists/checklists.constants';
import { BLUEPRINT_IDS_KEY, BLUEPRINT_RULE_KEY } from './repeating.constants';
import { fetchFilteredTaskList, searchChecklistTasks, dropEmployeeCache } from 'modules/checklists/checklists.cache';
import {
    findRepeatingTasks,
    findBlueprintForDiscontinue,
    deleteBlueprintWithTasks,
    findActiveBlueprints,
    findBlueprintsByIds,
} from './repeating.model';
import type { RecurringRow } from './repeating.model';
import { shapeRepeatingTask, shapeBlueprint } from './repeating.view';
import { shapeCreatedTask } from 'modules/checklists/checklists.view';
import { invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { REMINDER_CHECKLIST_TASKS_REVISION } from '../reminder.constants';
import type {
    RepeatingListResult,
    RepeatingSearchResult,
    SearchQuery,
    DiscontinueResult,
    BlueprintListResult,
    ShapedBlueprint,
} from './repeating.types';

export const fetchRepeating = (
    employeeId: string,
    page = 1,
    order: SearchQuery['order'] = 'OLDEST',
    year?: number,
): Promise<RepeatingListResult> =>
    fetchFilteredTaskList(
        REPEATING_LIST_REVISION_KEY(employeeId),
        page,
        order,
        year,
        () => findRepeatingTasks(employeeId, order, year),
        shapeRepeatingTask,
    );

export const searchRepeating = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    year: number | null = null,
    taskId?: string,
): Promise<RepeatingSearchResult> => {
    const where = { doer_id: employeeId, repeating_id: { not: null }, ...buildYearWhere(year, 'planned_at') };
    return searchChecklistTasks(employeeId, 'repeating', where, q, page, order, year, shapeRepeatingTask, taskId);
};

export const endRepeating = async (id: string, employeeId: string): Promise<DiscontinueResult> => {
    const rule = await findBlueprintForDiscontinue(id);

    if (!rule) throw err('Recurring task not found.', 404);
    if (rule.doer_id !== employeeId) throw err('Only the doer can discontinue.', 403);

    const overdue = await deleteBlueprintWithTasks(id);

    await Promise.all([
        redis.del(REPEATING_LIST_REVISION_KEY(rule.doer_id), UNPLANNED_LIST_REVISION_KEY(rule.doer_id)),
        redis.del(BLUEPRINT_IDS_KEY(rule.doer_id, rule.frequency)),
        redis.del(BLUEPRINT_RULE_KEY(id)),
        dropEmployeeCache(rule.doer_id),
        dropEmployeeCache(employeeId),
        invalidateAnalyze(rule.doer_id),
        redis.del(REMINDER_CHECKLIST_TASKS_REVISION(rule.doer_id)),
    ]);

    return { doer_id: rule.doer_id, overdue: overdue.map(shapeCreatedTask) };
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
            await Promise.all([
                redisRecord.set(cacheKey, idsArr, jitter(REDIS_TTL)),
                ...all.map((r) => redisRecord.set(BLUEPRINT_RULE_KEY(r.id), shapeBlueprint(r), jitter(REDIS_TTL))),
            ]);
            return idsArr;
        });
    }

    const mvals = ids.length > 0 ? await redisRecord.mget(...ids.map((id) => BLUEPRINT_RULE_KEY(id))) : [];
    const missMap = new Map<string, ShapedBlueprint>();
    const missingIds = ids.filter((_, i) => mvals[i] === null);
    if (missingIds.length > 0) {
        const rows = await findBlueprintsByIds(missingIds);
        await Promise.all(
            rows.map((r) => {
                const shaped = shapeBlueprint(r);
                missMap.set(r.id, shaped);
                return redisRecord.set(BLUEPRINT_RULE_KEY(r.id), shaped, jitter(REDIS_TTL));
            }),
        );
    }
    const rules = ids
        .map((id, i) => (mvals[i] !== null ? (JSON.parse(mvals[i]!) as ShapedBlueprint) : (missMap.get(id) ?? null)))
        .filter((r): r is ShapedBlueprint => r !== null);

    return { rules };
};
