import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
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
