import { describe, it, expect } from 'vitest';
import {
    MAX_ENTRIES_MESSAGE,
    NOT_ACCEPTING_MESSAGE,
    NOT_FOUND_MESSAGE,
    carriedFieldIndexes,
    isCarriedValueValid,
    isSchemaReshaped,
    presentPublicForm,
} from 'features/chainlists/public/PublicFormPage.model';
import type { PublicFormData } from 'features/chainlists/public/PublicFormPage.model';
import type { FormFieldSchema } from 'features/chainlists/shared/series/BlueprintItem.types';

const field = (label: string, type: FormFieldSchema['type'] = 'text', extra: Partial<FormFieldSchema> = {}) => ({
    label,
    type,
    ...extra,
});

const form = (overrides: Partial<PublicFormData> = {}): PublicFormData => ({
    project_name: 'Project',
    blueprint_id: 'blueprint',
    blueprint_name: 'Blueprint',
    form_schema: [field('Name')],
    setting_external_form_enabled: true,
    max_entries_reached: false,
    next_serial_number: 1,
    ...overrides,
});

describe('presentPublicForm', () => {
    it('shows the form while external responses are accepted', () => {
        expect(presentPublicForm({ kind: 'form', form: form() })).toEqual({ state: 'ready', message: null });
    });

    it('goes to error mode when external responses are switched off, and back to the form when switched on', () => {
        const off = presentPublicForm({ kind: 'form', form: form({ setting_external_form_enabled: false }) });
        expect(off).toEqual({ state: 'message', message: NOT_ACCEPTING_MESSAGE });
        expect(off.message).toMatchObject({ variant: 'error', subtitle: 'Form is not accepting responses.' });

        const on = presentPublicForm({ kind: 'form', form: form({ setting_external_form_enabled: true }) });
        expect(on).toEqual({ state: 'ready', message: null });
    });

    it('shows the maximum entries message once the form is full', () => {
        const full = presentPublicForm({ kind: 'form', form: form({ max_entries_reached: true }) });
        expect(full).toEqual({ state: 'message', message: MAX_ENTRIES_MESSAGE });
    });

    it('reports responses switched off ahead of the maximum entries message', () => {
        const both = presentPublicForm({
            kind: 'form',
            form: form({ setting_external_form_enabled: false, max_entries_reached: true }),
        });
        expect(both.message).toBe(NOT_ACCEPTING_MESSAGE);
    });

    it('shows the not found message when the form is gone', () => {
        expect(presentPublicForm({ kind: 'gone' })).toEqual({ state: 'message', message: NOT_FOUND_MESSAGE });
    });
});

describe('carriedFieldIndexes and isSchemaReshaped', () => {
    const previous = [field('Name'), field('Age', 'number'), field('Notes')];

    it('carries every field in place when the schema is unchanged', () => {
        const carried = carriedFieldIndexes(previous, [...previous]);
        expect(carried).toEqual([0, 1, 2]);
        expect(isSchemaReshaped(previous, carried)).toBe(false);
    });

    it('treats a new field as not carried and the schema as reshaped', () => {
        const next = [...previous, field('Email')];
        const carried = carriedFieldIndexes(previous, next);
        expect(carried).toEqual([0, 1, 2, -1]);
        expect(isSchemaReshaped(previous, carried)).toBe(true);
    });

    it('moves values with their fields when a field is removed or reordered', () => {
        const removed = carriedFieldIndexes(previous, [previous[0]!, previous[2]!]);
        expect(removed).toEqual([0, 2]);
        expect(isSchemaReshaped(previous, removed)).toBe(true);

        const reordered = carriedFieldIndexes(previous, [previous[2]!, previous[0]!, previous[1]!]);
        expect(reordered).toEqual([2, 0, 1]);
        expect(isSchemaReshaped(previous, reordered)).toBe(true);
    });

    it('does not carry a field whose label was renamed or whose type changed', () => {
        const renamed = carriedFieldIndexes(previous, [field('Full name'), previous[1]!, previous[2]!]);
        expect(renamed).toEqual([-1, 1, 2]);

        const retyped = carriedFieldIndexes(previous, [previous[0]!, field('Age', 'text'), previous[2]!]);
        expect(retyped).toEqual([0, -1, 2]);
        expect(isSchemaReshaped(previous, retyped)).toBe(true);
    });

    it('carries nothing on the first load and counts a non-empty schema as reshaped', () => {
        const carried = carriedFieldIndexes([], previous);
        expect(carried).toEqual([-1, -1, -1]);
        expect(isSchemaReshaped([], carried)).toBe(true);
    });

    it('keeps an empty schema unchanged', () => {
        expect(isSchemaReshaped([], carriedFieldIndexes([], []))).toBe(false);
    });
});

describe('isCarriedValueValid', () => {
    const picker = field('Colour', 'options', { options: ['Red', 'Green', 3] });

    it('keeps any value for fields that are not option lists', () => {
        expect(isCarriedValueValid(field('Name'), 'anything')).toBe(true);
        expect(isCarriedValueValid(field('Photos', 'photos'), ['blob:one'])).toBe(true);
    });

    it('keeps a selected option only while it is still on the list', () => {
        expect(isCarriedValueValid(picker, 'Red')).toBe(true);
        expect(isCarriedValueValid(picker, '3')).toBe(true);
        expect(isCarriedValueValid(picker, 'Blue')).toBe(false);
    });

    it('keeps an empty selection', () => {
        expect(isCarriedValueValid(picker, '')).toBe(true);
    });
});
