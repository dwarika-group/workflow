import {
    deleteRecords,
    getAllRecords,
    getRecord,
    putRecord,
    readStoredList,
    updateStoredList,
} from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { PipelineBlueprintData } from './BlueprintItem.types';

export const PIPELINE_BLUEPRINTS_STORE: IndexedDbStore = 'ListPipelineBlueprints';
const BLUEPRINT_EXPANSION_STORE: IndexedDbStore = 'SystemBlueprintExpansion';

interface BlueprintExpansionRecord {
    id: string;
    is_expanded: boolean;
    created_at: number;
    updated_at: number;
}

export const updatePipelineBlueprints = (
    employeeId: string,
    update: (blueprints: PipelineBlueprintData[]) => PipelineBlueprintData[],
) => updateStoredList<PipelineBlueprintData>(employeeId, PIPELINE_BLUEPRINTS_STORE, update);

export async function getBlueprintExpanded(ownerId: string, blueprintId: string): Promise<boolean> {
    const record = await getRecord<BlueprintExpansionRecord>(ownerId, BLUEPRINT_EXPANSION_STORE, blueprintId);
    return record?.is_expanded ?? false;
}

export const setBlueprintExpanded = (ownerId: string, blueprintId: string, expanded: boolean) =>
    putRecord<BlueprintExpansionRecord>(ownerId, BLUEPRINT_EXPANSION_STORE, { id: blueprintId, is_expanded: expanded });

export async function pruneBlueprintExpansion(ownerId: string): Promise<void> {
    const [blueprints, expansions] = await Promise.all([
        readStoredList<PipelineBlueprintData>(ownerId, PIPELINE_BLUEPRINTS_STORE),
        getAllRecords<BlueprintExpansionRecord>(ownerId, BLUEPRINT_EXPANSION_STORE),
    ]);
    const listed = new Set(blueprints.map(({ id }) => id));
    await deleteRecords(
        ownerId,
        BLUEPRINT_EXPANSION_STORE,
        expansions.filter(({ id }) => !listed.has(id)).map(({ id }) => id),
    );
}
