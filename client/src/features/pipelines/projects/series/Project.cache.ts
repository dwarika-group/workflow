import { createEntityCache } from 'services/entityCache';
import type { PipelineProjectData } from './ProjectItem.types';

type ProjectRecord = Omit<PipelineProjectData, 'created_at' | 'updated_at'> & {
    project_created_at: string;
    project_updated_at: string;
    created_at: number;
    updated_at: number;
};

const projectCache = createEntityCache<PipelineProjectData, ProjectRecord>({
    store: 'DataPipelineProjectCatalog',
    toRecord: (project) => {
        const { created_at, updated_at, ...rest } = project;
        return { ...rest, project_created_at: created_at, project_updated_at: updated_at };
    },
    fromRecord: ({
        created_at: _created_at,
        updated_at: _updated_at,
        project_created_at,
        project_updated_at,
        ...rest
    }) =>
        ({
            ...rest,
            created_at: project_created_at,
            updated_at: project_updated_at,
        }) as PipelineProjectData,
});

export const getCachedProjects = projectCache.getAll;
export const cacheProjects = projectCache.cacheAll;
export const cacheProject = projectCache.cacheOne;
export const removeCachedProject = projectCache.remove;
export const reconcileCachedProjects = projectCache.reconcile;
