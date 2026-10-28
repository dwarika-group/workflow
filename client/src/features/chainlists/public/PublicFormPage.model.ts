import type { FormFieldSchema } from 'features/chainlists/shared/series/BlueprintItem.types';

export interface StateMessage {
    variant: 'loading' | 'success' | 'error';
    title: string;
    subtitle?: string;
}

export interface PublicFormData {
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
    form_schema: FormFieldSchema[];
    setting_external_form_enabled: boolean;
    max_entries_reached: boolean;
    next_serial_number: number;
}

export type PublicFormResult = { kind: 'form'; form: PublicFormData } | { kind: 'gone' };

export interface PublicFormPresentation {
    state: 'ready' | 'message';
    message: StateMessage | null;
}

const MAX_ROWS_PER_PROJECT_BLUEPRINT = 100_000;

const errorMessage = (subtitle: string): StateMessage => ({ variant: 'error', title: 'Error', subtitle });

export const NOT_FOUND_MESSAGE = errorMessage('Form was not found in our system.');
export const NOT_ACCEPTING_MESSAGE = errorMessage('Form is not accepting responses.');
export const MAX_ENTRIES_MESSAGE = errorMessage(
    `This project has reached the maximum of ${MAX_ROWS_PER_PROJECT_BLUEPRINT.toLocaleString()} entries for this blueprint.`,
);

export const presentPublicForm = (result: PublicFormResult): PublicFormPresentation => {
    if (result.kind === 'gone') return { state: 'message', message: NOT_FOUND_MESSAGE };
    if (!result.form.setting_external_form_enabled) return { state: 'message', message: NOT_ACCEPTING_MESSAGE };
    if (result.form.max_entries_reached) return { state: 'message', message: MAX_ENTRIES_MESSAGE };
    return { state: 'ready', message: null };
};

export const carriedFieldIndexes = (previous: FormFieldSchema[], next: FormFieldSchema[]): number[] =>
    next.map((field) => previous.findIndex((prior) => prior.label === field.label && prior.type === field.type));

export const isSchemaReshaped = (previous: FormFieldSchema[], carried: number[]): boolean =>
    carried.length !== previous.length || carried.some((from, to) => from !== to);

export const isCarriedValueValid = (field: FormFieldSchema, value: string | string[]): boolean =>
    field.type !== 'options' ||
    typeof value !== 'string' ||
    value === '' ||
    (field.options ?? []).map(String).includes(value);
