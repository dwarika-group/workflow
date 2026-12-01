import type { shapeWorkspaceTask } from './workspace.view';

export type { BlueprintParam, WorkspaceListQuery, WorkspaceSearchQuery } from './workspace.validation';

export type ShapedWorkspaceTask = ReturnType<typeof shapeWorkspaceTask> & { can_choose_doer?: boolean };

interface Pagination {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export interface WorkspaceTasksResult {
    tasks: ShapedWorkspaceTask[];
    pagination: Pagination;
}
