import type {
    ChainlistBlueprintData,
    ChainlistFileUpload,
} from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { SearchFilters } from 'providers/LayoutProvider';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';

export interface BlueprintOption {
    id: string;
    name: string;
}

export interface WorkspaceTask {
    id: string;
    step_id: string;
    step_name: string;
    planned_at: string | null;
    chosen_doer_id?: string | null;
    can_choose_doer?: boolean;
    duration: number;
    setting_file_upload: ChainlistFileUpload;
    setting_remarks: boolean;
    setting_record_location: boolean;
    attachments: TaskAttachment[];
    remarks: string | null;
    row_id: string;
    serial_number: number;
    form_data: RowFormField[];
    row_created_at: string;
    project_id: string;
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
}

export interface WorkspaceSlotState {
    selectedBlueprint: BlueprintOption | null;
    dialogOpen: boolean;
    tasks: WorkspaceTask[];
    tasksHasNextPage: boolean;
}

export interface WorkspaceSlotHandle {
    openDialog: () => void;
    closeDialog: () => void;
    selectBlueprint: (blueprintId: string) => void;
    searchTasks: (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => void;
}

export interface WorkspaceViewOwnProps {
    canWrite: boolean;
    projects: ChainlistProjectData[];
    pendingIds: Set<string>;
    writeLocked: boolean;
    blueprintOptions: BlueprintOption[];
    blueprints: ChainlistBlueprintData[];
    hasFreshBlueprints: boolean;
    filters: SearchFilters;
    onStateChange: (state: WorkspaceSlotState) => void;
}
