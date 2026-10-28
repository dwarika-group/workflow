import { getRecord, mergeRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { createEntityCache } from 'services/entityCache';
import type { PipelineBlueprintData } from './BlueprintItem.types';

const BLUEPRINT_STORE: IndexedDbStore = 'DataPipelineBlueprints';

type BlueprintRecord = Omit<PipelineBlueprintData, 'created_at' | 'updated_at'> & {
    blueprint_created_at: string;
    blueprint_updated_at: string;
    is_expanded?: boolean;
    created_at: number;
    updated_at: number;
};

const blueprintCache = createEntityCache<PipelineBlueprintData, BlueprintRecord>({
    store: BLUEPRINT_STORE,
    toRecord: (blueprint) => {
        const { created_at, updated_at, ...rest } = blueprint;
        return { ...rest, blueprint_created_at: created_at, blueprint_updated_at: updated_at };
    },
    fromRecord: ({
        created_at: _created_at,
        updated_at: _updated_at,
        blueprint_created_at,
        blueprint_updated_at,
        is_expanded: _is_expanded,
        ...rest
    }) =>
        ({
            ...rest,
            created_at: blueprint_created_at,
            updated_at: blueprint_updated_at,
        }) as PipelineBlueprintData,
    filter: (r) => r.name !== undefined,
});

export const getCachedBlueprints = blueprintCache.getAll;
export const cacheBlueprints = blueprintCache.cacheAll;
export const cacheBlueprint = blueprintCache.cacheOne;
export const removeCachedBlueprint = blueprintCache.remove;
export const reconcileCachedBlueprints = blueprintCache.reconcile;

export async function getCachedBlueprintExpanded(ownerId: string, blueprintId: string): Promise<boolean> {
    const record = await getRecord<BlueprintRecord>(ownerId, BLUEPRINT_STORE, blueprintId);
    return record?.is_expanded ?? false;
}

export async function setCachedBlueprintExpanded(
    ownerId: string,
    blueprintId: string,
    expanded: boolean,
): Promise<void> {
    await mergeRecords<BlueprintRecord>(ownerId, BLUEPRINT_STORE, [{ id: blueprintId, is_expanded: expanded }]);
}
