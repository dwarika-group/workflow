import { FREQUENCY_LABEL } from 'components/Picker/FrequencyPicker/FrequencyPicker.model';
import { getAllRecords, deleteRecords, mergeRecords, patchMatchingRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type {
    UnplannedTaskData,
    RepeatingTaskData,
    DelegatedTaskData,
} from 'features/checklists/series/Main/ChecklistItem.types';

export type ChecklistKind = 'unplanned' | 'repeating' | 'delegated';
type ChecklistEntity = UnplannedTaskData | RepeatingTaskData | DelegatedTaskData;

const CHECKLIST_STORE: Record<ChecklistKind, IndexedDbStore> = {
    unplanned: 'DataChecklistUnplanned',
    repeating: 'DataChecklistRepeating',
    delegated: 'DataChecklistDelegated',
};

type ChecklistRecord<T extends ChecklistEntity> = T & { id: string; created_at: number; updated_at: number };

const toRecords = (items: ChecklistEntity[]) => items.map((item) => ({ ...item, remarks: item.remarks ?? null }));

export async function getCachedChecklist<T extends ChecklistEntity>(
    employeeId: string,
    kind: ChecklistKind,
): Promise<T[]> {
    const records = await getAllRecords<ChecklistRecord<ChecklistEntity>>(employeeId, CHECKLIST_STORE[kind]);
    return records.flatMap((record) => {
        if (!record.doer_id) return [];
        if (record.kind === 'repeating' && !Object.hasOwn(FREQUENCY_LABEL, record.frequency)) return [];
        const { created_at: _created_at, updated_at: _updated_at, ...item } = record;
        return [item as T];
    });
}

export async function cacheChecklistItems(
    employeeId: string,
    kind: ChecklistKind,
    items: ChecklistEntity[],
): Promise<void> {
    await mergeRecords<ChecklistRecord<ChecklistEntity>>(employeeId, CHECKLIST_STORE[kind], toRecords(items));
}

export async function cacheChecklistItem(
    employeeId: string,
    kind: ChecklistKind,
    item: ChecklistEntity,
): Promise<void> {
    await cacheChecklistItems(employeeId, kind, [item]);
}

export async function removeCachedChecklistItem(employeeId: string, kind: ChecklistKind, id: string): Promise<void> {
    await deleteRecords(employeeId, CHECKLIST_STORE[kind], [id]);
}

export async function removeCachedChecklistItems(
    employeeId: string,
    kind: ChecklistKind,
    ids: string[],
): Promise<void> {
    await deleteRecords(employeeId, CHECKLIST_STORE[kind], ids);
}

export async function reconcileCachedChecklist(
    employeeId: string,
    kind: ChecklistKind,
    items: ChecklistEntity[],
    arrivals: ReadonlySet<string>,
): Promise<void> {
    await reconcileRecords<ChecklistRecord<ChecklistEntity>>(
        employeeId,
        CHECKLIST_STORE[kind],
        toRecords(items),
        (task) => !arrivals.has(task.id) && !task.id.startsWith('temp_'),
    );
}

export async function cacheRepeatingRemarks(employeeId: string, repeatingId: string, remarks: string | null) {
    await patchMatchingRecords<ChecklistRecord<RepeatingTaskData>>(
        employeeId,
        CHECKLIST_STORE.repeating,
        (task) => task.repeating_id === repeatingId,
        { remarks },
    );
}

export async function removeCachedRepeatingRule(employeeId: string, repeatingId: string): Promise<void> {
    const tasks = await getCachedChecklist<RepeatingTaskData>(employeeId, 'repeating');
    const ids = tasks.filter((task) => task.repeating_id === repeatingId).map(({ id }) => id);
    if (ids.length) await removeCachedChecklistItems(employeeId, 'repeating', ids);
}
