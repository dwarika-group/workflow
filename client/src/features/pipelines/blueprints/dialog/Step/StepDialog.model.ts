import type { SettingDef } from 'components';
import type { PipelineStepAction, PipelineFileUpload } from 'features/pipelines/blueprints/series/BlueprintItem.types';

export const NAME_MIN_CHARS = 10;
export const NAME_MAX_CHARS = 100;
export const MAX_DOERS = 10;

export const STEP_ACTION_OPTIONS: { value: PipelineStepAction; label: string }[] = [
    { value: 'CONTINUE_NEXT', label: 'Continue (Next)' },
    { value: 'CONTINUE_JUMP', label: 'Continue (Jump)' },
    { value: 'PREVIOUS_PURGE', label: 'Previous (Purge)' },
    { value: 'RESTART_PURGE', label: 'Restart (Purge)' },
    { value: 'RESTART_DUPLICATE', label: 'Restart (Duplicate)' },
    { value: 'STOP', label: 'Stop' },
];

export const FILE_REQUIRED_OPTIONS: { value: PipelineFileUpload; label: string }[] = [
    { value: 'OPTIONAL', label: 'Optional' },
    { value: 'BLOCK_YES', label: 'Block Yes' },
    { value: 'BLOCK_NO', label: 'Block No' },
    { value: 'BLOCK_BOTH', label: 'Block Both' },
];

interface StepSettingDef extends SettingDef {
    hideOnFirstStep?: boolean;
    options?: { value: PipelineFileUpload; label: string }[];
}

export const STEP_SETTINGS = [
    {
        key: 'utilityMode',
        name: 'Utility Mode',
        description: 'Collect remarks, forms or files without blocking the flow',
    },
    { key: 'async', name: 'Async Mode', description: 'Start the next step immediately instead of blocking' },
    {
        key: 'additionalDuration',
        name: 'Additional Duration',
        description: "Add the form's duration to this step's own duration",
    },
    {
        key: 'inheritTime',
        name: 'Inherit Time',
        description: "Always takes from the previous step's planned time",
        hideOnFirstStep: true,
    },
    {
        key: 'examineTimetable',
        name: 'Examine Timetable',
        description: "Skip ahead to the doers' next available working time",
    },
    { key: 'notifyDoers', name: 'Notify Doers', description: 'Notify all doers when this step becomes their task' },
    {
        key: 'chooseDoer',
        name: 'Choose Doer',
        description: "Let the previous step's doer pick who does this step",
        hideOnFirstStep: true,
    },
    {
        key: 'recordLocation',
        name: 'Record Location',
        description: "Record the doer's GPS coordinates on step resolve",
    },
    { key: 'remarks', name: 'Doer Remarks', description: 'Let doers leave a remark that other doers can view' },
    { key: 'formSubmit', name: 'Form Submit', description: 'Add form links that doers can open from this step' },
    {
        key: 'fileUpload',
        name: 'File Upload',
        description: 'Allow doers to attach files when completing this step',
        options: FILE_REQUIRED_OPTIONS,
    },
] as const satisfies readonly StepSettingDef[];

export type StepSettingKey = (typeof STEP_SETTINGS)[number]['key'];

export const UTILITY_MODE_SETTINGS: readonly StepSettingKey[] = [
    'utilityMode',
    'async',
    'remarks',
    'formSubmit',
    'fileUpload',
];

export { UNIT_OPTIONS, VALUE_OPTIONS, toMinutes, fromMinutes, formatDuration } from 'components/FormEngine/duration';
export type { DurationUnit } from 'components/FormEngine/duration';

export { STEP_COLOR_PICKER_OPTIONS, STEP_COLOR_DEFAULT_VALUE, toPickerColor, fromPickerColor } from 'utils/stepColors';
