import type { SettingDef } from 'components';

export const NAME_MIN_CHARS = 10;
export const NAME_MAX_CHARS = 100;

export const FORMULA_LABEL_MAX_CHARS = 25;
export const FORMULA_MAX_CHARS = 250;
export const MAX_FORMULA_FIELDS = 10;

export const LINK_STEP_SETTINGS = [
    { key: 'async', name: 'Async Mode', description: 'Start the next step immediately instead of blocking' },
    {
        key: 'independentForm',
        name: 'Independent Form',
        description: "Use its own start form instead of the parent's",
    },
    {
        key: 'forwardUploads',
        name: 'Forward Uploads',
        description: 'Copy earlier step uploads to the linked Start card',
    },
    {
        key: 'customColumns',
        name: 'Computed Columns',
        description: "Add computed formula columns to this step's card",
    },
] as const satisfies readonly SettingDef[];

export type LinkStepSettingKey = (typeof LINK_STEP_SETTINGS)[number]['key'];

export { STEP_COLOR_PICKER_OPTIONS, STEP_COLOR_DEFAULT_VALUE, toPickerColor, fromPickerColor } from 'utils/stepColors';
