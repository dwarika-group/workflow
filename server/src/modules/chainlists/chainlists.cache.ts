import { dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems } from 'util/cacheItems.util';
import {
    TIMELINE_BLUEPRINT_ITEMS_PATTERN,
    TIMELINE_OPTIONS_PROJECTS_PATTERN,
    TIMELINE_PROJECT_ITEM_KEY,
    TIMELINE_PROJECT_ITEMS_PATTERN,
    TIMELINE_PATTERN,
    TIMELINE_PROJECT_PATTERNS,
    TIMELINE_SEARCHES_PATTERN,
    WORKSPACE_ITEM_PATTERN,
} from './timeline/timeline.constants';
import { FORMS_PATTERN, FORMS_PROJECT_PATTERNS, FORMS_SEARCHES_PATTERN } from './forms/forms.constants';
import { WORKSPACE_PATTERN, WORKSPACE_SEARCHES_PATTERN } from './workspace/workspace.constants';

const dropPatterns = async (patterns: readonly string[]): Promise<void> => {
    await Promise.all(patterns.map(dropCachedPattern));
};

export const invalidateTimeline = (projectId: string): Promise<void> =>
    dropPatterns(TIMELINE_PROJECT_PATTERNS(projectId));

export const invalidateWorkspace = (): Promise<void> => dropCachedPattern(WORKSPACE_PATTERN);

export const invalidateWorkspaceTasks = (taskIds: readonly string[]): Promise<void> =>
    dropPatterns(taskIds.map(WORKSPACE_ITEM_PATTERN));

export const invalidateChainlistBlueprints = (): Promise<void> => dropPatterns([TIMELINE_PATTERN, FORMS_PATTERN]);

export const invalidateChainlistProjects = async (projectIds?: readonly string[]): Promise<void> => {
    await Promise.all([
        dropPatterns([
            TIMELINE_OPTIONS_PROJECTS_PATTERN,
            TIMELINE_BLUEPRINT_ITEMS_PATTERN,
            ...FORMS_PROJECT_PATTERNS,
            ...(projectIds ? [] : [TIMELINE_PROJECT_ITEMS_PATTERN]),
        ]),
        projectIds ? dropCachedItems(TIMELINE_PROJECT_ITEM_KEY, projectIds) : undefined,
    ]);
};

export const invalidateChainlistPeopleSearches = (): Promise<void> =>
    dropPatterns([WORKSPACE_SEARCHES_PATTERN, TIMELINE_SEARCHES_PATTERN, FORMS_SEARCHES_PATTERN]);

export const invalidateWorkspaceTaskDetails = async (taskIds: readonly string[]): Promise<void> => {
    if (!taskIds.length) return;
    await Promise.all([invalidateWorkspaceTasks(taskIds), dropCachedPattern(WORKSPACE_SEARCHES_PATTERN)]);
};
