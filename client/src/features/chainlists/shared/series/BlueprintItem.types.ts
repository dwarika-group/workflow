import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import type { FormFieldType, FormFieldConfig } from 'components/FormEngine';
export type { FormFieldType, FormFieldConfig };

export type ChainlistStepType = 'STEP' | 'LINK';
export type ChainlistStepAction =
    'CONTINUE_NEXT' | 'CONTINUE_JUMP' | 'PREVIOUS_PURGE' | 'RESTART_PURGE' | 'RESTART_DUPLICATE' | 'STOP';
export type ChainlistFileUpload = 'DISABLED' | 'OPTIONAL' | 'BLOCK_YES' | 'BLOCK_NO' | 'BLOCK_BOTH';

export interface FormulaField {
    label: string;
    formula: string;
}

export interface ChainlistStep {
    id: string;
    position: number;
    name: string;
    color: string | null;
    type: ChainlistStepType;
    duration: number;
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    form_links: StepFormLink[];
    setting_file_upload: ChainlistFileUpload;
    setting_record_location: boolean;
    setting_additional_duration: boolean;
    setting_utility_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    setting_computed_columns: boolean;
    formula_data: FormulaField[];
    setting_yes_action: ChainlistStepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: ChainlistStepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: ChainlistStepAction;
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

export interface ChainlistBlueprintData {
    id: string;
    name: string;
    description: string;
    form: FormFieldConfig[];
    created_at: string;
    updated_at: string;
    steps: ChainlistStep[];
    has_projects: boolean;
    parents: BlueprintRef[];
    setting_independent_form: boolean;
}
