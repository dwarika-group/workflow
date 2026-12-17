import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { PipelineRepeatingData } from './RepeatingItem.types';

export const PIPELINE_REPEATING_STORE: IndexedDbStore = 'ListPipelineRepeating';

export const updatePipelineRepeating = (
    employeeId: string,
    update: (repeating: PipelineRepeatingData[]) => PipelineRepeatingData[],
) => updateStoredList<PipelineRepeatingData>(employeeId, PIPELINE_REPEATING_STORE, update);
