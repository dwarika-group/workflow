import type { Dispatch, SetStateAction } from 'react';
import type { SearchFilters } from 'providers/LayoutProvider';
import type { PaginationMeta } from 'utils/pagination';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { RowFormField, PointResolution, TaskAttachment } from 'features/chainlists/shared/series/Task.types';

export interface TaskPoint {
    id: string;
    step_id: string;
    blueprint_id: string;
    planned_at: string | null;
    resolution: PointResolution | null;
    resolved_at: string | null;
    attachments: TaskAttachment[];
    remarks: string | null;
    chosen_doer_id: string | null;
    linked_row_id: string | null;
    link_serial_number: number | null;
    link_form_data: RowFormField[] | null;
}

export interface TaskRow {
    id: string;
    serial_number: number;
    form_data: RowFormField[];
    created_at: string;
    points: TaskPoint[];
}

export interface BlueprintRows {
    blueprint_id: string;
    rows: TaskRow[];
    pagination: PaginationMeta;
}

export interface NewRowEvent {
    project_id: string;
    blueprint_id: string;
    row: TaskRow;
}

export interface TimelineViewModelInput {
    pendingIds?: Set<string>;
    initialProjectId: string | null;
    projects: ChainlistProjectData[];
    setProjects: Dispatch<SetStateAction<ChainlistProjectData[]>>;
    blueprints: ChainlistBlueprintData[];
    filters: SearchFilters;
    currentEmployeeId: string | null;
    onTimelineUnavailable: (projectId: string) => void;
}

export interface TimelineSlotState {
    selectedProjectId?: string | null;
    selectedProject: ChainlistProjectData | null;
    dialogOpen: boolean;
    rows: TaskRow[];
    steps: ChainlistBlueprintData['steps'];
}

export interface TimelineSlotHandle {
    openDialog: () => void;
    closeDialog: () => void;
    selectTimeline: (projectId: string) => void;
    searchRows: (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => void;
    clearSelectedProject: () => void;
}

export interface TimelineViewOwnProps {
    initialProjectId: string | null;
    slotIndex: number;
    position: number;
    canWrite: boolean;
    writeLocked: boolean;
    currentEmployeeId: string | null;
    pendingIds?: Set<string>;
    projects: ChainlistProjectData[];
    setProjects: Dispatch<SetStateAction<ChainlistProjectData[]>>;
    blueprints: ChainlistBlueprintData[];
    filters: SearchFilters;
    onCloseProject: () => void;
    onTimelineUnavailable: (slotIndex: number, projectId: string) => void;
    onStateChange: (slotIndex: number, state: TimelineSlotState) => void;
}
