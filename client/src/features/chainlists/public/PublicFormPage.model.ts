import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

export interface StateMessage {
    variant: 'loading' | 'success' | 'error';
    title: string;
    subtitle?: string;
}

export interface PublicFormData {
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
    form: FormFieldConfig[];
    setting_external_form_enabled: boolean;
    max_entries_reached: boolean;
    response_limit_message?: string;
    next_serial_number: number;
}

export interface PublicFormNames {
    project_name: string;
    blueprint_name: string;
}

export type PublicFormResult =
    { kind: 'form'; form: PublicFormData } | { kind: 'gone' } | { kind: 'locked'; names: PublicFormNames | null };

export interface PublicFormPresentation {
    state: 'ready' | 'message' | 'password';
    message: StateMessage | null;
}

export const INCORRECT_PASSWORD = 'Password is incorrect.';

export const isPasswordRejection = (res: { httpStatus?: number; error?: unknown }): boolean =>
    res.httpStatus === 401 && typeof (res.error as { form_password?: unknown } | null)?.form_password === 'string';

export const publicFormNamesOf = (value: unknown): PublicFormNames | null => {
    const { project_name, blueprint_name } = (value ?? {}) as Record<string, unknown>;
    return typeof project_name === 'string' && typeof blueprint_name === 'string'
        ? { project_name, blueprint_name }
        : null;
};

const errorMessage = (subtitle: string): StateMessage => ({ variant: 'error', title: 'Error', subtitle });

export const NOT_FOUND_MESSAGE = errorMessage('Form was not found in our system.');
export const NOT_ACCEPTING_MESSAGE = errorMessage('Form is not accepting responses.');
export const MAX_ENTRIES_MESSAGE = errorMessage('Blueprint entry limit reached.');

export const presentPublicForm = (result: PublicFormResult): PublicFormPresentation => {
    if (result.kind === 'locked') return { state: 'password', message: null };
    if (result.kind === 'gone') return { state: 'message', message: NOT_FOUND_MESSAGE };
    if (!result.form.setting_external_form_enabled) return { state: 'message', message: NOT_ACCEPTING_MESSAGE };
    if (result.form.response_limit_message)
        return { state: 'message', message: errorMessage(result.form.response_limit_message) };
    if (result.form.max_entries_reached) return { state: 'message', message: MAX_ENTRIES_MESSAGE };
    return { state: 'ready', message: null };
};

export const carriedFieldIndexes = (previous: FormFieldConfig[], next: FormFieldConfig[]): number[] =>
    next.map((field) => previous.findIndex((prior) => prior.label === field.label && prior.type === field.type));

export const isFormReshaped = (previous: FormFieldConfig[], carried: number[]): boolean =>
    carried.length !== previous.length || carried.some((from, to) => from !== to);

export const isCarriedValueValid = (field: FormFieldConfig, value: string | string[]): boolean =>
    field.type !== 'options' ||
    typeof value !== 'string' ||
    value === '' ||
    (field.options ?? []).map(String).includes(value);
