import type {
    ChainlistBlueprintData,
    ChainlistFileUpload,
} from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { TimeFilters } from 'providers/LayoutProvider';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import type { TimeOrder } from 'utils/sortOrder';

export interface WorkspaceTask {
    id: string;
    step_id: string;
    step_name: string;
    planned_at: string | null;
    completed_at?: string;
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
    tasks: WorkspaceTask[];
    tasksHasNextPage: boolean;
}

export interface WorkspaceSlotHandle {
    searchTasks: (q: string, order: TimeOrder) => void;
}

export interface WorkspaceViewOwnProps {
    canWrite: boolean;
    projects: ChainlistProjectData[];
    pendingIds: Set<string>;
    writeLocked: boolean;
    blueprints: ChainlistBlueprintData[];
    hasFreshBlueprints: boolean;
    filters: TimeFilters;
    onStateChange: (state: WorkspaceSlotState) => void;
}
