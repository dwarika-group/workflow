import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL } from 'config/cache.config';
import { BLUEPRINT_RULE_KEY } from './repeating.constants';
import { findBlueprintsByIds, type RecurringRow } from './repeating.model';
import { shapeBlueprint } from './repeating.view';
import type { ShapedBlueprint } from './repeating.types';

export const cacheBlueprint = (rule: RecurringRow) =>
    redisRecord.set(BLUEPRINT_RULE_KEY(rule.id), shapeBlueprint(rule), jitter(REDIS_TTL));

export const getCachedBlueprints = async (ids: string[]): Promise<ShapedBlueprint[]> => {
    const mvals = ids.length > 0 ? await redisRecord.mget(...ids.map((id) => BLUEPRINT_RULE_KEY(id))) : [];
    const missMap = new Map<string, ShapedBlueprint>();
    const missingIds = ids.filter((_, i) => mvals[i] === null);
    if (missingIds.length > 0) {
        const rows = await findBlueprintsByIds(missingIds);
        await Promise.all(
            rows.map((r) => {
                const shaped = shapeBlueprint(r);
                missMap.set(r.id, shaped);
                return cacheBlueprint(r);
            }),
        );
    }
    return ids
        .map((id, i) => (mvals[i] !== null ? (JSON.parse(mvals[i]!) as ShapedBlueprint) : (missMap.get(id) ?? null)))
        .filter((r): r is ShapedBlueprint => r !== null);
};
