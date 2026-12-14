import { carriedFieldIndexes, hasFormSchemaChanged, isCarriedValueValid } from 'components/FormEngine/formSchema';
import { describe, it, expect } from 'vitest';
import {
    MAX_ENTRIES_MESSAGE,
    NOT_ACCEPTING_MESSAGE,
    NOT_FOUND_MESSAGE,
    isPasswordRejection,
    presentPublicForm,
    publicFormNamesOf,
} from 'features/chainlists/public/PublicFormPage.model';
import {
    formPasswordHeaders,
    generateFormPassword,
    isValidFormPassword,
} from 'features/chainlists/shared/utility/formPassword';
import type { PublicFormData } from 'features/chainlists/public/PublicFormPage.model';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';

const field = (label: string, type: FormFieldConfig['type'] = 'text', extra: Partial<FormFieldConfig> = {}) => ({
    label,
    type,
    ...extra,
});

const form = (overrides: Partial<PublicFormData> = {}): PublicFormData => ({
    project_name: 'Project',
    blueprint_id: 'blueprint',
    blueprint_name: 'Blueprint',
    form: [field('Name')],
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

describe('carriedFieldIndexes and hasFormSchemaChanged', () => {
    const previous = [field('Name'), field('Age', 'number'), field('Notes')];

    it('carries every field in place when the form is unchanged', () => {
        const carried = carriedFieldIndexes(previous, [...previous]);
        expect(carried).toEqual([0, 1, 2]);
        expect(hasFormSchemaChanged(previous, [...previous])).toBe(false);
    });

    it('treats a new field as not carried and the form as reshaped', () => {
        const next = [...previous, field('Email')];
        const carried = carriedFieldIndexes(previous, next);
        expect(carried).toEqual([0, 1, 2, -1]);
        expect(hasFormSchemaChanged(previous, next)).toBe(true);
    });

    it('moves values with their fields when a field is removed or reordered', () => {
        const removed = carriedFieldIndexes(previous, [previous[0]!, previous[2]!]);
        expect(removed).toEqual([0, 2]);
        expect(hasFormSchemaChanged(previous, [previous[0]!, previous[2]!])).toBe(true);

        const reordered = carriedFieldIndexes(previous, [previous[2]!, previous[0]!, previous[1]!]);
        expect(reordered).toEqual([2, 0, 1]);
        expect(hasFormSchemaChanged(previous, [previous[2]!, previous[0]!, previous[1]!])).toBe(true);
    });

    it('does not carry a field whose label was renamed or whose type changed', () => {
        const renamed = carriedFieldIndexes(previous, [field('Full name'), previous[1]!, previous[2]!]);
        expect(renamed).toEqual([-1, 1, 2]);

        const retyped = carriedFieldIndexes(previous, [previous[0]!, field('Age', 'text'), previous[2]!]);
        expect(retyped).toEqual([0, -1, 2]);
        expect(hasFormSchemaChanged(previous, [previous[0]!, field('Age', 'text'), previous[2]!])).toBe(true);
    });

    it('carries nothing on the first load and counts a non-empty form as reshaped', () => {
        const carried = carriedFieldIndexes([], previous);
        expect(carried).toEqual([-1, -1, -1]);
        expect(hasFormSchemaChanged([], previous)).toBe(true);
    });

    it('keeps an empty form unchanged', () => {
        expect(hasFormSchemaChanged([], [])).toBe(false);
    });
});

it('detects changed options or validation on an existing field', () => {
    const previous: FormFieldConfig[] = [{ ...field('Colour', 'options'), options: ['Red'] }];
    const next: FormFieldConfig[] = [{ ...previous[0]!, options: ['Blue'], required: true }];
    expect(carriedFieldIndexes(previous, next)).toEqual([0]);
    expect(hasFormSchemaChanged(previous, next)).toBe(true);
    expect(isCarriedValueValid(next[0]!, 'Red')).toBe(false);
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

describe('password protected forms', () => {
    it('shows the password prompt instead of the form while locked', () => {
        expect(presentPublicForm({ kind: 'locked', names: null })).toEqual({ state: 'password', message: null });
        expect(
            presentPublicForm({ kind: 'locked', names: { project_name: 'Project', blueprint_name: 'Blueprint' } }),
        ).toEqual({ state: 'password', message: null });
    });

    it('reads the project and blueprint names sent with a locked answer', () => {
        expect(
            publicFormNamesOf({ form_password: 'required', project_name: 'Project', blueprint_name: 'Blueprint' }),
        ).toEqual({ project_name: 'Project', blueprint_name: 'Blueprint' });
        expect(publicFormNamesOf({ form_password: 'required' })).toBeNull();
        expect(publicFormNamesOf({ project_name: 'Project' })).toBeNull();
        expect(publicFormNamesOf(null)).toBeNull();
        expect(publicFormNamesOf(undefined)).toBeNull();
    });

    it('treats only a 401 that names the form password as a password rejection', () => {
        expect(isPasswordRejection({ httpStatus: 401, error: { form_password: 'required' } })).toBe(true);
        expect(isPasswordRejection({ httpStatus: 401, error: { form_password: 'incorrect' } })).toBe(true);
        expect(isPasswordRejection({ httpStatus: 401 })).toBe(false);
        expect(isPasswordRejection({ httpStatus: 401, error: null })).toBe(false);
        expect(isPasswordRejection({ httpStatus: 403, error: { form_password: 'incorrect' } })).toBe(false);
        expect(isPasswordRejection({})).toBe(false);
    });

    it('sends the header only when there is a password', () => {
        expect(formPasswordHeaders('Open#25')).toEqual({ 'X-Form-Password': 'Open#25' });
        expect(formPasswordHeaders(null)).toBeUndefined();
        expect(formPasswordHeaders('')).toBeUndefined();
    });

    it('accepts the same passwords as the server: 5 to 300 printable characters without spaces', () => {
        expect(isValidFormPassword('Open#25!~{}')).toBe(true);
        expect(isValidFormPassword('abcde')).toBe(true);
        expect(isValidFormPassword('x'.repeat(300))).toBe(true);
        expect(isValidFormPassword('')).toBe(false);
        expect(isValidFormPassword('abcd')).toBe(false);
        expect(isValidFormPassword('x'.repeat(301))).toBe(false);
        expect(isValidFormPassword('two words')).toBe(false);
        expect(isValidFormPassword('cafés')).toBe(false);
    });

    it('rejects passwords shorter than the settings minimum', () => {
        expect(isValidFormPassword('abcd')).toBe(false);
        expect(isValidFormPassword('abcde')).toBe(true);
    });

    it('generates random 10-character passwords with small and capital letters and a number', () => {
        const passwords = Array.from({ length: 200 }, () => generateFormPassword());
        for (const password of passwords) {
            expect(password).toHaveLength(10);
            expect(isValidFormPassword(password)).toBe(true);
            expect(password).toMatch(/^[A-HJ-NP-Za-km-np-z2-9]+$/);
            expect(password).toMatch(/[A-Z]/);
            expect(password).toMatch(/[a-z]/);
            expect(password).toMatch(/[0-9]/);
        }
        expect(new Set(passwords).size).toBe(200);
        expect(generateFormPassword(16)).toHaveLength(16);
    });
});
