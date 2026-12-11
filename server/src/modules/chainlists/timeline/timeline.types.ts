import type { CascadeRow, CascadeStep, CascadeTask, NewRowEvent } from './timeline.cascade';
import type { shapeBlueprint, shapeProject, shapeTask, shapeRow } from './timeline.view';
import type { shapeStep } from 'modules/pipelines/blueprints/blueprints.view';
import type { ProjectFormSettings } from 'util/settings.util';

export type {
    ProjectParam,
    RowListQuery,
    RowSearchQuery,
    RowParam,
    FormDataEntry,
    RowCreateBody,
} from './timeline.validation';

export type ShapedStep = ReturnType<typeof shapeStep>;
export type ShapedBlueprint = ReturnType<typeof shapeBlueprint>;
export type ShapedProject = ReturnType<typeof shapeProject>;
export type ShapedTask = ReturnType<typeof shapeTask>;
export type ShapedRow = ReturnType<typeof shapeRow>;

export interface ShapedNewRow {
    project_id: string;
    blueprint_id: string;
    row: ShapedRow;
}

export interface SpawnRowResult {
    row: CascadeRow;
    newRows: NewRowEvent[];
    updatedTasks: CascadeTask[];
}

export interface SpawnRowProject {
    id: string;
    name: string;
    blueprint_id: string;
    blueprint: {
        name: string;
        steps: CascadeStep[];
    };
}

export type { ProjectFormSettings };

export type ProjectFormSettingInput = Omit<ProjectFormSettings, 'setting_password_protect_form'> & {
    setting_password_protect_form?: string | null;
};

export interface ResolvedProject extends ProjectFormSettings {
    id: string;
    name: string;
    start_number: number | null;
    blueprint_id: string;
    blueprint: {
        name: string;
        steps: CascadeStep[];
        form: unknown;
    };
}

interface Pagination {
    current_page: number;
    total_pages: number;
    has_next: boolean;
}

export interface BlueprintListResult {
    blueprints: ShapedBlueprint[];
}
export interface ProjectListResult {
    projects: ShapedProject[];
}
export interface TimelineOptionsResult {
    blueprints: ShapedBlueprint[];
    projects: ShapedProject[];
}

export interface BlueprintRowGroup {
    blueprint_id: string;
    rows: ShapedRow[];
    pagination: Pagination;
}

export interface TimelineRowsResult {
    blueprints: BlueprintRowGroup[];
}

export interface PublicFormResult {
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
    form: unknown;
    setting_external_form_enabled: boolean;
    max_entries_reached: boolean;
    response_limit_message?: string;
    next_serial_number: number;
}

export type PublicFormNames = Pick<PublicFormResult, 'project_name' | 'blueprint_name'>;

export interface CreateTimelineRowResult {
    project_id: string;
    blueprint_id: string;
    row: ShapedRow;
    newRows: ShapedNewRow[];
    updatedTasks: ShapedTask[];
}

export interface CascadeFinalizeResult {
    project_id: string;
    tasks: ShapedTask[];
    newRows: ShapedNewRow[];
    modifiedRow: ShapedNewRow | null;
    analyzeEmployeeIds: string[];
}

export interface TaskFileResult {
    project_id: string;
    task: ShapedTask;
}
export interface RowAttachmentResult {
    project_id: string;
    blueprint_id: string;
    row: ShapedRow;
}
export type TaskAttachment =
    { type: 'photo'; url: string } | { type: 'document'; url: string } | { type: 'location'; lat: number; lng: number };

export type DoerChoice = { choice: 'DOER'; employee_id: string } | { choice: 'EVERYONE' } | { choice: 'SKIP' };

export interface FormField {
    label: string;
    type: 'text' | 'number' | 'options' | 'photos' | 'documents' | 'duration' | 'serial' | 'location';
    required?: boolean;
    location_parts?: import('util/formLocation').LocationParts;
    decimal?: boolean;
    regex?: string;
    error?: string;
    hint?: string;
    min?: number;
    max?: number;
    minLength?: number;
    maxLength?: number;
    options?: (string | number)[];
    default?: string | number | [string, number];
    row?: number;
}
