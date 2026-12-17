import {
    deleteRecords,
    getAllRecords,
    getRecord,
    putRecord,
    readStoredList,
    updateStoredList,
} from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { WorkspaceTask } from './WorkspaceView.types';

export const WORKSPACE_STORE: IndexedDbStore = 'ListChainlistWorkspace';
const WORKSPACE_EXPANSION_STORE: IndexedDbStore = 'SystemWorkspaceExpansion';

interface WorkspaceExpansionRecord {
    id: string;
    is_expanded: boolean;
    created_at: number;
    updated_at: number;
}

export const updateWorkspaceTasks = (employeeId: string, update: (tasks: WorkspaceTask[]) => WorkspaceTask[]) =>
    updateStoredList<WorkspaceTask>(employeeId, WORKSPACE_STORE, update);

export async function getWorkspaceTaskExpanded(ownerId: string, taskId: string): Promise<boolean> {
    const record = await getRecord<WorkspaceExpansionRecord>(ownerId, WORKSPACE_EXPANSION_STORE, taskId);
    return record?.is_expanded ?? false;
}

export const setWorkspaceTaskExpanded = (ownerId: string, taskId: string, expanded: boolean) =>
    putRecord<WorkspaceExpansionRecord>(ownerId, WORKSPACE_EXPANSION_STORE, { id: taskId, is_expanded: expanded });

export async function pruneWorkspaceExpansion(ownerId: string): Promise<void> {
    const [tasks, expansions] = await Promise.all([
        readStoredList<WorkspaceTask>(ownerId, WORKSPACE_STORE),
        getAllRecords<WorkspaceExpansionRecord>(ownerId, WORKSPACE_EXPANSION_STORE),
    ]);
    const listed = new Set(tasks.map(({ id }) => id));
    await deleteRecords(
        ownerId,
        WORKSPACE_EXPANSION_STORE,
        expansions.filter(({ id }) => !listed.has(id)).map(({ id }) => id),
    );
}
