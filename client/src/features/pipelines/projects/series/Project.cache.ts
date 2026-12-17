import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { PipelineProjectData } from './ProjectItem.types';

export const PIPELINE_PROJECTS_STORE: IndexedDbStore = 'ListPipelineProjects';

export const updatePipelineProjects = (
    employeeId: string,
    update: (projects: PipelineProjectData[]) => PipelineProjectData[],
) => updateStoredList<PipelineProjectData>(employeeId, PIPELINE_PROJECTS_STORE, update);
