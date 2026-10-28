import type { shapeProject } from './projects.view';

export type {
    ProjectParam,
    SearchQuery,
    ProjectCreateItem,
    ProjectCreateBody,
    ProjectUpdateBody,
    ProjectFormSettingUpdateBody,
} from './projects.validation';

export type ShapedProject = ReturnType<typeof shapeProject>;

interface Pagination {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export interface ProjectSearchResult {
    projects: ShapedProject[];
    pagination: Pagination;
}
export interface RemovedRowRef {
    id: string;
    project_id: string;
    blueprint_id: string;
}

export interface RemoveProjectResult {
    blueprint_id: string;
    has_projects: boolean;
    removed_repeating_ids: string[];
    removed_rows: RemovedRowRef[];
}
