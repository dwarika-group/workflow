import { getRecord, patchMatchingRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { createEntityCache } from 'services/entityCache';
import type { WorkspaceTask } from './WorkspaceView.types';

const WORKSPACE_STORE: IndexedDbStore = 'DataChainlistWorkspace';

type WorkspaceTaskRecord = WorkspaceTask & {
    is_expanded?: boolean;
    created_at: number;
    updated_at: number;
};

const workspaceCache = createEntityCache<WorkspaceTask, WorkspaceTaskRecord>({
    store: WORKSPACE_STORE,
    toRecord: (task) => task,
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, is_expanded: _is_expanded, ...task }) =>
        task as WorkspaceTask,
});

export const getCachedWorkspaceTasks = async (ownerId: string) =>
    (await workspaceCache.getAll(ownerId)).filter((task) => task.blueprint_id && task.step_id);
export const cacheWorkspaceTasks = workspaceCache.cacheAll;
export const cacheWorkspaceTask = workspaceCache.cacheOne;
export const removeCachedWorkspaceTask = workspaceCache.remove;
export const removeCachedWorkspaceTasks = workspaceCache.removeMany;

export async function getCachedWorkspaceTaskExpanded(ownerId: string, taskId: string): Promise<boolean> {
    const record = await getRecord<WorkspaceTaskRecord>(ownerId, WORKSPACE_STORE, taskId);
    return record?.is_expanded ?? false;
}

export async function setCachedWorkspaceTaskExpanded(
    ownerId: string,
    taskId: string,
    expanded: boolean,
): Promise<void> {
    await patchMatchingRecords<WorkspaceTaskRecord>(ownerId, WORKSPACE_STORE, (task) => task.id === taskId, {
        is_expanded: expanded,
    });
}

export const reconcileCachedWorkspaceTasks = workspaceCache.reconcile;

export const patchCachedWorkspaceTask = (ownerId: string, id: string, changes: Partial<WorkspaceTask>) =>
    patchMatchingRecords<WorkspaceTaskRecord>(ownerId, WORKSPACE_STORE, (task) => task.id === id, changes);
