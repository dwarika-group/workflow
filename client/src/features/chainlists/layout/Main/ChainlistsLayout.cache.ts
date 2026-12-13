import { createEntityCache } from 'services/entityCache';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

type BlueprintRecord = Omit<ChainlistBlueprintData, 'created_at' | 'updated_at'> & {
    blueprint_created_at: string;
    blueprint_updated_at: string;
    created_at: number;
    updated_at: number;
};

type ProjectRecord = Omit<ChainlistProjectData, 'created_at' | 'updated_at'> & {
    project_created_at: string;
    project_updated_at: string;
    created_at: number;
    updated_at: number;
};

const blueprintCache = createEntityCache<ChainlistBlueprintData, BlueprintRecord>({
    store: 'DataChainlistBlueprints',
    toRecord: (blueprint) => {
        const { created_at, updated_at, ...rest } = blueprint;
        return { ...rest, blueprint_created_at: created_at, blueprint_updated_at: updated_at };
    },
    fromRecord: ({
        created_at: _created_at,
        updated_at: _updated_at,
        blueprint_created_at,
        blueprint_updated_at,
        ...rest
    }) =>
        ({
            ...rest,
            created_at: blueprint_created_at,
            updated_at: blueprint_updated_at,
        }) as ChainlistBlueprintData,
    filter: (r) => r.name !== undefined,
});

const projectCache = createEntityCache<ChainlistProjectData, ProjectRecord>({
    store: 'DataChainlistProjectOptions',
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
        }) as ChainlistProjectData,
    filter: (r) => r.name !== undefined,
});

export const getCachedBlueprints = blueprintCache.getAll;
export const cacheBlueprints = blueprintCache.cacheAll;
export const cacheBlueprint = blueprintCache.cacheOne;
export const removeCachedBlueprint = blueprintCache.remove;
export const reconcileCachedBlueprints = blueprintCache.reconcile;

export const getCachedProjects = projectCache.getAll;
export const cacheProjects = projectCache.cacheAll;
export const cacheProject = projectCache.cacheOne;
export const removeCachedProject = projectCache.remove;
export const reconcileCachedProjects = projectCache.reconcile;
