import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import type { FormFieldType, FormFieldConfig } from 'components/FormEngine';
export type { FormFieldType, FormFieldConfig };

export type PipelineStepType = 'STEP' | 'LINK';
export type PipelineStepAction =
    'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP';
export type PipelineFileUpload = 'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH';

export interface FormulaField {
    label: string;
    formula: string;
}

export interface PipelineStep {
    id: string;
    position: number;
    name: string;
    color: string | null;
    type: PipelineStepType;
    duration: number;
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    form_links: StepFormLink[];
    setting_file_upload: PipelineFileUpload;
    setting_record_location: boolean;
    setting_additional_duration: boolean;
    setting_utility_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    setting_computed_columns: boolean;
    formula_data: FormulaField[];
    setting_yes_action: PipelineStepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: PipelineStepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: PipelineStepAction;
    setting_skip_jump_step_id: string | null;
    link_blueprint: { id: string; name: string } | null;
    doer_ids: string[];
    created_at: string;
    updated_at: string;
}

export interface BlueprintRef {
    id: string;
    name: string;
}

export interface PipelineBlueprintData {
    id: string;
    name: string;
    description: string;
    project_names?: string[];
    form: FormFieldConfig[];
    steps: PipelineStep[];
    has_projects: boolean;
    parents: BlueprintRef[];
    setting_independent_form: boolean;
    created_at: string;
    updated_at: string;
}

export interface BlueprintItemProps {
    record: PipelineBlueprintData;
    blueprintById: ReadonlyMap<string, PipelineBlueprintData>;
    isMenuOpen?: boolean;
    menuDisabled?: boolean;
    index?: number;
    canWrite?: boolean;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
    onAddStep: (blueprintId: string) => void;
    onAddLinkStep: (blueprintId: string) => void;
    onSwapSteps: (blueprintId: string, stepAId: string, stepBId: string) => void;
    onMoveSteps: (blueprintId: string, stepAId: string, stepBId: string) => void;
    reorderModeArmed: boolean;
    onExpandedChange: (blueprintId: string, isExpanded: boolean) => void;
    pendingIds?: Set<string>;
    stepMenuOpenId: string | null;
    onStepMenuOpen: (stepId: string, anchor: HTMLElement) => void;
}
