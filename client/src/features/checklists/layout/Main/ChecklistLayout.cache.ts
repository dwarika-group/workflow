import { getAllRecords, deleteRecords, mergeRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { matchesChecklistYear } from './ChecklistLayout.model';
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

export async function getCachedChecklist<T extends ChecklistEntity>(
    employeeId: string,
    kind: ChecklistKind,
): Promise<T[]> {
    const records = await getAllRecords<ChecklistRecord<T>>(employeeId, CHECKLIST_STORE[kind]);
    return records.map(({ created_at: _created_at, updated_at: _updated_at, ...item }) => item as unknown as T);
}

export async function cacheChecklistItems<T extends ChecklistEntity & { id: string }>(
    employeeId: string,
    kind: ChecklistKind,
    items: T[],
): Promise<void> {
    await mergeRecords<ChecklistRecord<T>>(
        employeeId,
        CHECKLIST_STORE[kind],
        items as unknown as Array<Partial<ChecklistRecord<T>> & { id: string }>,
    );
}

export async function cacheChecklistItem<T extends ChecklistEntity & { id: string }>(
    employeeId: string,
    kind: ChecklistKind,
    item: T,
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

export async function reconcileCachedChecklist<T extends ChecklistEntity & { id: string }>(
    employeeId: string,
    kind: ChecklistKind,
    items: T[],
    year: number,
): Promise<void> {
    await reconcileRecords<ChecklistRecord<T>>(
        employeeId,
        CHECKLIST_STORE[kind],
        items as unknown as Array<Partial<ChecklistRecord<T>> & { id: string }>,
        (task) => matchesChecklistYear(task, year) && !task.id.startsWith('temp_'),
    );
}
