import type { FormFieldConfig } from './FormEngine.types';
import { stableStringify } from 'utils/stableStringify';

export const carriedFieldIndexes = (previous: FormFieldConfig[], next: FormFieldConfig[]): number[] =>
    next.map((field) => previous.findIndex((prior) => prior.label === field.label && prior.type === field.type));

export const hasFormSchemaChanged = (previous: FormFieldConfig[], next: FormFieldConfig[]): boolean =>
    stableStringify(previous) !== stableStringify(next);

export const isCarriedValueValid = (field: FormFieldConfig, value: string | string[]): boolean =>
    field.type !== 'options' ||
    typeof value !== 'string' ||
    value === '' ||
    (field.options ?? []).map(String).includes(value);
