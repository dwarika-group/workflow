import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import type { Employee } from 'providers/EmployeeProvider';
import type { PipelineStepAction, PipelineFileUpload } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export interface StepDialogPayload {
    doers: Employee[];
    name: string;
    color: string | null;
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
    setting_yes_action: PipelineStepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: PipelineStepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: PipelineStepAction;
    setting_skip_jump_step_id: string | null;
}

export interface StepViewRecord {
    doerNames: string[];
    name: string;
    color: string | null;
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
    setting_yes_action: PipelineStepAction;
    yesStepName: string | null;
    setting_no_action: PipelineStepAction;
    noStepName: string | null;
    setting_skip_action: PipelineStepAction;
    skipStepName: string | null;
}

export interface BlueprintStepOption {
    id: string;
    position: number;
    name: string;
    color: string | null;
    yesJumpStepId: string | null;
    noJumpStepId: string | null;
    skipJumpStepId: string | null;
}

export interface StepDialogProps {
    isOpen: boolean;
    mode?: 'edit' | 'view';
    formType?: 'create' | 'modify';
    forceEnable?: boolean;
    viewRecord?: StepViewRecord | null;
    initialData?: StepDialogPayload | null;
    isFirstStep?: boolean;
    stepNumber: number;
    allSteps?: BlueprintStepOption[];
    currentStepId?: string;
    serverFieldErrors?: Record<string, string[]>;
    onSave: (payload: StepDialogPayload) => void;
    onCancel: () => void;
}
