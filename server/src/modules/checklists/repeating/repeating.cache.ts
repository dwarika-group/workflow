import { dropCached } from 'util/cacheBuild.util';
import { cacheAsideItems } from 'util/list.util';
import { dropCachedItems, pickCachedItems, readCachedItems, refreshCachedItems } from 'util/cacheItems.util';
import { BLUEPRINT_ITEM_KEY, BLUEPRINT_LIST_KEY } from './repeating.constants';
import { findActiveBlueprints, findBlueprintsByIds } from './repeating.model';
import { shapeBlueprint } from './repeating.view';
import type { ShapedBlueprint } from './repeating.types';

export const getCachedBlueprints = async (ids: string[]): Promise<ShapedBlueprint[]> =>
    pickCachedItems(ids, await readCachedItems(BLUEPRINT_ITEM_KEY, ids, findBlueprintsByIds, shapeBlueprint));

export const loadBlueprintOptions = (employeeId: string): Promise<ShapedBlueprint[]> =>
    cacheAsideItems({
        idsKey: BLUEPRINT_LIST_KEY(employeeId),
        itemKey: BLUEPRINT_ITEM_KEY,
        rebuild: () => findActiveBlueprints(employeeId),
        fetchMissing: findBlueprintsByIds,
        shape: shapeBlueprint,
    });

export const refreshBlueprintCache = async (id: string): Promise<void> => {
    await refreshCachedItems(BLUEPRINT_ITEM_KEY, [id], findBlueprintsByIds, shapeBlueprint);
};

export const invalidateBlueprintItems = (ids: readonly string[]): Promise<void> =>
    dropCachedItems(BLUEPRINT_ITEM_KEY, ids);

export const invalidateBlueprintList = (employeeIds: readonly string[]): Promise<void> =>
    dropCached(employeeIds.map(BLUEPRINT_LIST_KEY));
