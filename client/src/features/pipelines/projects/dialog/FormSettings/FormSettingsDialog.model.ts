import { DEFAULT_LOCATION_PARTS } from '@shared/form-location';
import { toMinutes } from 'components/FormEngine/duration';
import type { DurationUnit } from 'components/FormEngine/duration';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistFormSetting } from 'features/chainlists/shared/series/ProjectItem.types';
import type { FormSettingDraft } from './FormSettingsDialog.types';
import type { SettingDef } from 'components';

export const FORM_SETTINGS = [
    {
        key: 'acceptInternalResponses',
        name: 'Accept Internal Responses',
        description: 'Allow signed-in users to open and submit the form in the app',
    },
    {
        key: 'acceptExternalResponses',
        name: 'Accept External Responses',
        description: 'Allow users to open and submit the form through its public link',
    },
    {
        key: 'passwordProtectResponses',
        name: 'Password Protect Responses',
        description: 'Require users to enter a password to open and submit the form',
    },
    {
        key: 'limitResponses',
        name: 'Limit Responses',
        description: 'Stop accepting responses at a serial number or after a date',
    },
] as const satisfies readonly SettingDef[];

export type FormSettingKey = (typeof FORM_SETTINGS)[number]['key'];

export const formPasswordOf = (setting: FormSettingDraft): string | null =>
    setting.setting_password_protect_form ?? null;

export const isFormPasswordProtected = (setting: ChainlistFormSetting) => setting.password_required;

const keepEditOrTake = <K extends keyof ChainlistFormSetting>(
    key: K,
    draft: ChainlistFormSetting,
    previous: ChainlistFormSetting,
    incoming: ChainlistFormSetting,
): ChainlistFormSetting[K] => ((draft[key] ?? null) === (previous[key] ?? null) ? incoming[key] : draft[key]);

export const isFormSettingEdited = (draft: FormSettingDraft, baseline: FormSettingDraft): boolean =>
    draft.setting_internal_form_enabled !== baseline.setting_internal_form_enabled ||
    draft.setting_external_form_enabled !== baseline.setting_external_form_enabled ||
    formPasswordOf(draft) !== formPasswordOf(baseline) ||
    isFormPasswordProtected(draft) !== isFormPasswordProtected(baseline) ||
    (draft.serial_number_limit ?? null) !== (baseline.serial_number_limit ?? null) ||
    (draft.date_limit ?? null) !== (baseline.date_limit ?? null);

export const rebaseFormSetting = (
    draft: FormSettingDraft,
    previous: FormSettingDraft,
    incoming: FormSettingDraft,
): FormSettingDraft => {
    const password =
        formPasswordOf(draft) !== formPasswordOf(previous) ||
        isFormPasswordProtected(draft) !== isFormPasswordProtected(previous)
            ? draft
            : incoming;
    return {
        setting_internal_form_enabled: keepEditOrTake('setting_internal_form_enabled', draft, previous, incoming),
        setting_external_form_enabled: keepEditOrTake('setting_external_form_enabled', draft, previous, incoming),
        ...(incoming.serial_number_limit !== undefined || draft.serial_number_limit !== undefined
            ? { serial_number_limit: keepEditOrTake('serial_number_limit', draft, previous, incoming) }
            : {}),
        ...(incoming.date_limit !== undefined || draft.date_limit !== undefined
            ? { date_limit: keepEditOrTake('date_limit', draft, previous, incoming) }
            : {}),
        password_required: password.password_required,
        ...(password.setting_password_protect_form !== undefined
            ? { setting_password_protect_form: password.setting_password_protect_form }
            : {}),
    };
};

const exampleUploadFilename = (ext: string): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${ext}`;
};

const exampleUploadUrls = (uploadBaseUrl: string, type: 'photo' | 'document', ext: string, count: number): string[] =>
    Array.from({ length: count }, () => `${uploadBaseUrl}/${type}/${exampleUploadFilename(ext)}/show`);

const exampleFieldValue = (field: FormFieldConfig, uploadBaseUrl: string): string | string[] => {
    if (field.type === 'location') {
        const parts = field.location_parts ?? DEFAULT_LOCATION_PARTS;
        return [
            parts.coordinates ? '22.5726, 88.3639' : '',
            parts.city ? 'Kolkata' : '',
            parts.area ? 'Park Street' : '',
        ];
    }
    if (field.type === 'duration' && Array.isArray(field.default)) {
        const [unit, amount] = field.default;
        return String(toMinutes(unit as DurationUnit, Number(amount)));
    }
    if (field.default !== undefined && field.type !== 'photos' && field.type !== 'duration') {
        if (field.type !== 'options') return String(field.default);
        const allowed = (field.options ?? []).map((o) => String(o));
        if (allowed.includes(String(field.default))) return String(field.default);
    }
    if (field.type === 'options') return String(field.options?.[0] ?? '');
    if (field.type === 'photos') return exampleUploadUrls(uploadBaseUrl, 'photo', 'webp', Math.max(field.min ?? 1, 1));
    if (field.type === 'documents')
        return exampleUploadUrls(uploadBaseUrl, 'document', 'pdf', Math.max(field.min ?? 1, 1));
    const min = field.min ?? 1;
    const sample = 'example';
    return sample.length >= min ? sample : sample.padEnd(min, 'x');
};

export const buildExamplePayload = (form: FormFieldConfig[], uploadBaseUrl: string): string => {
    const items = form.map((field) => ({ label: field.label, data: exampleFieldValue(field, uploadBaseUrl) }));
    return JSON.stringify(items, null, 2);
};

export const DEFAULT_FORM_SETTING: ChainlistFormSetting = {
    setting_internal_form_enabled: false,
    setting_external_form_enabled: false,
    password_required: false,
};
