import { dropCachedPattern } from 'util/cacheBuild.util';
import { TIMELINE_PROJECT_PATTERNS, WORKSPACE_ITEM_PATTERN } from './timeline/timeline.constants';

const dropPatterns = async (patterns: readonly string[]): Promise<void> => {
    await Promise.all(patterns.map(dropCachedPattern));
};

export const invalidateTimeline = (projectId: string): Promise<void> =>
    dropPatterns(TIMELINE_PROJECT_PATTERNS(projectId));

export const invalidateWorkspace = (): Promise<void> => dropCachedPattern('v1:chainlists:workspace:*');

export const invalidateWorkspaceTasks = (taskIds: readonly string[]): Promise<void> =>
    dropPatterns(taskIds.map(WORKSPACE_ITEM_PATTERN));

export const invalidateChainlistBlueprints = (): Promise<void> =>
    dropPatterns(['v1:chainlists:timeline:*', 'v1:chainlists:forms:*', 'v1:chainlists:form:*']);

export const invalidateChainlistProjects = (): Promise<void> =>
    dropPatterns(['v1:chainlists:timeline:options:*', 'v1:chainlists:forms:*', 'v1:chainlists:form:metadata:*']);

export const invalidateChainlistPeopleSearches = (): Promise<void> =>
    dropPatterns([
        'v1:chainlists:workspace:search:*',
        'v1:chainlists:timeline:search:*',
        'v1:chainlists:forms:search:*',
    ]);

export const invalidateWorkspaceTaskDetails = async (taskIds: readonly string[]): Promise<void> => {
    if (!taskIds.length) return;
    await Promise.all([invalidateWorkspaceTasks(taskIds), dropCachedPattern('v1:chainlists:workspace:search:*')]);
};
