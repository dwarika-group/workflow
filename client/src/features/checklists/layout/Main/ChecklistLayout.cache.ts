import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore, PendingChanges } from 'services/indexedDb';
import type { BlueprintRule } from 'features/checklists/service/ChecklistService';
import type {
    UnplannedTaskData,
    RepeatingTaskData,
    DelegatedTaskData,
} from 'features/checklists/series/Main/ChecklistItem.types';

export interface ChecklistKindData {
    unplanned: UnplannedTaskData;
    repeating: RepeatingTaskData;
    delegated: DelegatedTaskData;
}

export type ChecklistKind = keyof ChecklistKindData;

export const CHECKLIST_KINDS: ChecklistKind[] = ['unplanned', 'repeating', 'delegated'];

export const CHECKLIST_STORE: Record<ChecklistKind, IndexedDbStore> = {
    unplanned: 'ListChecklistUnplanned',
    repeating: 'ListChecklistRepeating',
    delegated: 'ListChecklistDelegated',
};

export const updateChecklist = <K extends ChecklistKind>(
    employeeId: string,
    kind: K,
    update: (tasks: ChecklistKindData[K][]) => ChecklistKindData[K][],
) => updateStoredList<ChecklistKindData[K]>(employeeId, CHECKLIST_STORE[kind], update);

export const pendingChecklistTasks = (
    employeeId: string | null | undefined,
    ids: string[],
    kinds: ChecklistKind[] = CHECKLIST_KINDS,
): PendingChanges[] => kinds.map((kind) => ({ employeeId, store: CHECKLIST_STORE[kind], ids }));

export const CHECKLIST_BLUEPRINTS_STORE: IndexedDbStore = 'ListChecklistBlueprints';

export const updateChecklistBlueprints = (employeeId: string, update: (rules: BlueprintRule[]) => BlueprintRule[]) =>
    updateStoredList<BlueprintRule>(employeeId, CHECKLIST_BLUEPRINTS_STORE, update);
