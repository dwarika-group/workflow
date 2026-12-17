import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL } from 'config/cache.config';
import { dropCached, readCached, settleCached, trackCached } from 'util/cacheBuild.util';
import { BLUEPRINT_ITEM_KEY, BLUEPRINT_LIST_KEY } from './repeating.constants';
import { findActiveBlueprints, findBlueprintsByIds, type RecurringRow } from './repeating.model';
import { shapeBlueprint } from './repeating.view';
import type { ShapedBlueprint } from './repeating.types';

const cacheBlueprint = (rule: RecurringRow) =>
    redisRecord.set(BLUEPRINT_ITEM_KEY(rule.id), shapeBlueprint(rule), jitter(REDIS_TTL));

export const getCachedBlueprints = async (ids: string[]): Promise<ShapedBlueprint[]> => {
    if (!ids.length) return [];
    const cached = await redisRecord.mget(...ids.map(BLUEPRINT_ITEM_KEY));
    const byId = new Map<string, ShapedBlueprint>();
    cached.forEach((value, index) => {
        if (value) byId.set(ids[index]!, JSON.parse(value) as ShapedBlueprint);
    });
    const missingIds = ids.filter((id) => !byId.has(id));
    if (missingIds.length) {
        const load = (async () => {
            const rows = await findBlueprintsByIds(missingIds);
            await Promise.all(rows.map(cacheBlueprint));
            return rows;
        })();
        trackCached(missingIds.map(BLUEPRINT_ITEM_KEY), load);
        for (const row of await load) byId.set(row.id, shapeBlueprint(row));
    }
    return ids.map((id) => byId.get(id)).filter((rule): rule is ShapedBlueprint => Boolean(rule));
};

export const loadBlueprintOptionIds = (employeeId: string): Promise<string[]> =>
    readCached(BLUEPRINT_LIST_KEY(employeeId), async () => {
        const rows = await findActiveBlueprints(employeeId);
        await Promise.all(rows.map(cacheBlueprint));
        return rows.map(({ id }) => id);
    });

export const refreshBlueprintCache = async (id: string): Promise<void> => {
    await settleCached([BLUEPRINT_ITEM_KEY(id)]);
    const [rule] = await findBlueprintsByIds([id]);
    if (rule) await cacheBlueprint(rule);
};

export const invalidateBlueprintItems = (ids: readonly string[]): Promise<void> =>
    dropCached(ids.map(BLUEPRINT_ITEM_KEY));

export const invalidateBlueprintList = (employeeIds: readonly string[]): Promise<void> =>
    dropCached(employeeIds.map(BLUEPRINT_LIST_KEY));
