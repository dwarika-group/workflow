import { FORM_OPTIONS_MAX, locationResponseLabels } from 'util/formLocation';
import { z } from 'zod';
import { clientOrigin } from 'util/origin.util';
import type { ValidationSchema } from 'middleware/validation.middleware';
import {
    MAX_FORM_FIELDS,
    LABEL_MAX_CHARS,
    HINT_MAX_CHARS,
    FORM_TEXT_MAX_CHARS,
    REGEX_MAX_CHARS,
    OPTION_MAX_CHARS,
    MAX_BLUEPRINTS,
    MAX_STEPS_PER_BLUEPRINT,
    MAX_FORMULA_FIELDS,
    FORMULA_LABEL_MAX_CHARS,
    FORMULA_MAX_CHARS,
} from './blueprints.constants';

const paramSchema = z.object({ blueprint_id: z.string().cuid() });
export const iBlueprintParam: ValidationSchema = { schema: paramSchema, type: 'params' };
export type BlueprintParam = z.infer<typeof paramSchema>;

const stepParamSchema = z.object({ blueprint_id: z.string().cuid(), step_id: z.string().cuid() });
export const iStepParam: ValidationSchema = { schema: stepParamSchema, type: 'params' };

const MAX_FIELDS_PER_ROW = 3;
const DURATION_UNIT_MAX: Record<string, number> = { MINUTES: 59, HOURS: 23, DAYS: 29, MONTHS: 12 };

const formFieldSchema = z
    .object({
        label: z.string().min(1).max(LABEL_MAX_CHARS),
        type: z.enum(['text', 'number', 'options', 'photos', 'documents', 'duration', 'serial', 'location']),
        required: z.boolean().optional(),
        location_parts: z
            .object({ coordinates: z.boolean().optional(), city: z.boolean().optional(), area: z.boolean().optional() })
            .strict()
            .optional(),
        decimal: z.boolean().optional(),
        regex: z.string().min(1).max(REGEX_MAX_CHARS).optional(),
        error: z.string().min(1).max(200).optional(),
        hint: z.string().min(1).max(HINT_MAX_CHARS).optional(),
        min: z.number().optional(),
        max: z.number().optional(),
        minLength: z.number().int().optional(),
        maxLength: z.number().int().optional(),
        options: z
            .array(z.union([z.string().min(1).max(OPTION_MAX_CHARS), z.number()]))
            .min(1)
            .max(FORM_OPTIONS_MAX)
            .optional(),
        default: z.union([z.string(), z.number(), z.tuple([z.string(), z.number()])]).optional(),
        row: z.number().int().min(1).optional(),
    })
    .strict()
    .superRefine((field, ctx) => {
        if (field.location_parts && (field.type !== 'location' || !Object.values(field.location_parts).some(Boolean))) {
            ctx.addIssue({ code: 'custom', path: ['location_parts'], message: 'Choose at least one location value.' });
        }
        if (field.type === 'location' && field.default !== undefined) {
            ctx.addIssue({ code: 'custom', path: ['default'], message: 'Location cannot use a default value.' });
        }
        const allowDecimals = field.type === 'number' && field.decimal === true;
        if (field.type !== 'number' && field.decimal !== undefined) {
            ctx.addIssue({ code: 'custom', path: ['decimal'], message: 'Decimal is only allowed for number fields.' });
        }
        if (!allowDecimals) {
            for (const key of ['min', 'max'] as const) {
                if (field[key] !== undefined && !Number.isInteger(field[key])) {
                    ctx.addIssue({ code: 'custom', path: [key], message: 'Must be a whole number.' });
                }
            }
            if (field.type === 'number' && typeof field.default === 'number' && !Number.isInteger(field.default)) {
                ctx.addIssue({ code: 'custom', path: ['default'], message: 'Default must be a whole number.' });
            }
        }
    })
    .refine((field) => !((field.type === 'photos' || field.type === 'documents') && field.row !== undefined), {
        message: 'Row not allowed here.',
        path: ['row'],
    })
    .refine((field) => !((field.type === 'duration' || field.type === 'serial') && field.regex !== undefined), {
        message: 'Regex not allowed here.',
        path: ['regex'],
    })
    .refine((field) => !(field.type === 'number' && field.regex !== undefined), {
        message: 'Regex not allowed here.',
        path: ['regex'],
    })
    .refine((field) => !((field.type === 'duration' || field.type === 'serial') && field.required !== true), {
        message: 'Field must be required.',
        path: ['required'],
    })
    .refine((field) => !(field.type === 'text' && field.min === undefined), {
        message: 'Min value is required.',
        path: ['min'],
    })
    .refine((field) => !(field.type === 'text' && field.max === undefined), {
        message: 'Max value is required.',
        path: ['max'],
    })
    .refine((field) => field.type !== 'text' || (field.max ?? 0) <= FORM_TEXT_MAX_CHARS, {
        message: `Max cannot exceed ${FORM_TEXT_MAX_CHARS} for a text field.`,
        path: ['max'],
    })
    .refine((field) => !(field.type === 'number' && field.minLength === undefined), {
        message: 'Min length is required.',
        path: ['minLength'],
    })
    .refine((field) => !(field.type === 'number' && field.maxLength === undefined), {
        message: 'Max length is required.',
        path: ['maxLength'],
    })
    .refine((field) => !(field.min !== undefined && field.max !== undefined && field.min > field.max), {
        message: 'Min cannot exceed max.',
        path: ['min'],
    })
    .refine(
        (field) =>
            !(field.minLength !== undefined && field.maxLength !== undefined && field.minLength > field.maxLength),
        { message: 'Min length cannot exceed max.', path: ['minLength'] },
    )
    .refine(
        (field) =>
            !(
                (field.type === 'photos' || field.type === 'documents' || field.type === 'serial') &&
                field.default !== undefined
            ),
        {
            message: 'Default not allowed here.',
            path: ['default'],
        },
    )
    .refine((field) => !(field.type === 'text' && field.default !== undefined && typeof field.default !== 'string'), {
        message: 'Default must be text.',
        path: ['default'],
    })
    .refine(
        (field) =>
            field.type !== 'text' || typeof field.default !== 'string' || field.default.length <= FORM_TEXT_MAX_CHARS,
        {
            message: `Default text cannot exceed ${FORM_TEXT_MAX_CHARS} characters.`,
            path: ['default'],
        },
    )
    .refine((field) => !(field.type === 'number' && field.default !== undefined && typeof field.default !== 'number'), {
        message: 'Default must be a number.',
        path: ['default'],
    })
    .refine(
        (field) => {
            if (field.type !== 'duration' || field.default === undefined) return true;
            if (!Array.isArray(field.default)) return false;
            const [unit, amount] = field.default;
            const max = DURATION_UNIT_MAX[unit];
            return max !== undefined && Number.isInteger(amount) && amount >= 1 && amount <= max;
        },
        {
            message: 'Default is out of range.',
            path: ['default'],
        },
    )
    .refine(
        (field) =>
            !(
                field.type === 'options' &&
                field.default !== undefined &&
                !(field.options ?? []).map(String).includes(String(field.default))
            ),
        { message: 'Default must be an option.', path: ['default'] },
    );

const COUNTED_TYPES = ['text', 'number', 'options', 'location'];

const formArraySchema = z
    .array(formFieldSchema)
    .refine((fields) => fields.some((f) => f.type !== 'duration' && f.type !== 'serial'), {
        message: 'At least one field required.',
    })
    .refine(
        (fields) => {
            const labels = [
                ...fields.map((f) => f.label),
                ...fields.flatMap((f) => (f.type === 'location' ? locationResponseLabels(f) : [])),
            ];
            return new Set(labels).size === labels.length;
        },
        {
            message: 'Form labels must be unique.',
        },
    )
    .refine((fields) => fields.filter((f) => COUNTED_TYPES.includes(f.type)).length <= MAX_FORM_FIELDS, {
        message: 'Field limit has been reached.',
    })
    .refine(
        (fields) => {
            const rowCounts = new Map<number, number>();
            for (const field of fields) {
                if (typeof field.row !== 'number') continue;
                rowCounts.set(field.row, (rowCounts.get(field.row) ?? 0) + 1);
            }
            return [...rowCounts.values()].every((count) => count <= MAX_FIELDS_PER_ROW);
        },
        { message: 'Too many fields in row.' },
    )
    .refine((fields) => fields.filter((f) => f.type === 'photos').length <= 1, {
        message: 'Only one photos field.',
    })
    .refine((fields) => fields.filter((f) => f.type === 'documents').length <= 1, {
        message: 'Only one documents field.',
    })
    .refine((fields) => fields.filter((f) => f.type === 'location').length <= 1, {
        message: 'Only one location field.',
    })
    .refine((fields) => fields.filter((f) => f.type === 'duration').length <= 1, {
        message: 'Only one duration field.',
    })
    .refine((fields) => fields.filter((f) => f.type === 'serial').length <= 1, {
        message: 'Only one serial field.',
    })
    .refine(
        (fields) => {
            const durationRow = fields.find((f) => f.type === 'duration')?.row;
            if (typeof durationRow !== 'number') return true;
            return fields.filter((f) => f.row === durationRow).length === 1;
        },
        { message: 'Duration field must be alone.' },
    );

const updateSchema = z.object({
    name: z.string().min(1).max(100),
    description: z.string().min(10).max(300),
});
export const iUpdate: ValidationSchema = { schema: updateSchema, type: 'body' };

const createSchema = updateSchema.extend({
    form: formArraySchema,
});
export const iCreate: ValidationSchema = { schema: createSchema, type: 'body' };

const formUpdateSchema = z.object({
    form: formArraySchema,
});
export const iFormUpdate: ValidationSchema = { schema: formUpdateSchema, type: 'body' };

const STEP_ACTION_ENUM = z.enum([
    'CONTINUE_NEXT',
    'CONTINUE_JUMP',
    'PREVIOUS_PURGE',
    'RESTART_PURGE',
    'RESTART_DUPLICATE',
    'STOP',
]);
const stepColorSchema = z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .default(null);

const formulaFieldSchema = z.object({
    label: z.string().min(1).max(FORMULA_LABEL_MAX_CHARS),
    formula: z.string().min(1).max(FORMULA_MAX_CHARS),
});

const formulaArraySchema = z
    .array(formulaFieldSchema)
    .max(MAX_FORMULA_FIELDS)
    .refine((fields) => new Set(fields.map((f) => f.label)).size === fields.length, {
        message: 'Formula labels must be unique.',
    })
    .default([]);

const stepFormLinkPattern = /^https?:\/\/[^/?#]+\/form\/c[a-z0-9]{8,63}\/c[a-z0-9]{8,63}\/?(?:\?[^#]*)?$/i;
const MAX_STEP_FORM_URL_CHARS = 300;
const stepFormLinkSchema = z.object({
    label: z.string().trim().min(1).max(LABEL_MAX_CHARS),
    form: z
        .string()
        .trim()
        .max(MAX_STEP_FORM_URL_CHARS)
        .refine((value) => {
            if (!stepFormLinkPattern.test(value)) return false;
            try {
                const url = new URL(value);
                return url.origin === clientOrigin() && !url.username && !url.password && !url.hash;
            } catch {
                return false;
            }
        }, 'Enter a form link from this app.'),
});

const normalStepFieldsSchema = z.object({
    type: z.literal('STEP').default('STEP'),
    doer_ids: z.array(z.string().cuid()).min(1, 'At least one doer required.').max(10, 'Max 10 doers per step.'),
    name: z.string().min(10).max(100),
    color: stepColorSchema,
    duration: z.coerce.number().int().min(0).optional(),
    setting_async_mode: z.boolean().default(false),
    setting_inherit_time: z.boolean().default(false),
    setting_examine_timetable: z.boolean().default(false),
    setting_notify_doers: z.boolean().default(false),
    setting_choose_doer: z.boolean().default(false),
    setting_remarks: z.boolean().default(false),
    setting_form_submit: z.boolean().default(false),
    form_links: z
        .array(stepFormLinkSchema)
        .max(MAX_FORM_FIELDS)
        .refine((links) => new Set(links.map(({ label }) => label)).size === links.length, {
            message: 'Form labels must be unique.',
        })
        .default([]),
    setting_file_upload: z.enum(['DISABLED', 'OPTIONAL', 'BLOCK_YES', 'BLOCK_NO', 'BLOCK_BOTH']).default('DISABLED'),
    setting_record_location: z.boolean().default(false),
    setting_additional_duration: z.boolean().default(false),
    setting_utility_mode: z.boolean().default(false),
    setting_yes_action: STEP_ACTION_ENUM.default('CONTINUE_NEXT'),
    setting_yes_jump_step_id: z.string().cuid().nullable().default(null),
    setting_no_action: STEP_ACTION_ENUM.default('STOP'),
    setting_no_jump_step_id: z.string().cuid().nullable().default(null),
    setting_skip_action: STEP_ACTION_ENUM.default('CONTINUE_NEXT'),
    setting_skip_jump_step_id: z.string().cuid().nullable().default(null),
});

const linkStepFieldsSchema = z.object({
    type: z.literal('LINK'),
    name: z.string().min(10).max(100),
    color: stepColorSchema,
    link_blueprint_id: z.string().cuid(),
    setting_async_mode: z.boolean().default(false),
    setting_independent_form: z.boolean().default(false),
    setting_forward_uploads: z.boolean().default(false),
    setting_computed_columns: z.boolean().default(false),
    formula_data: formulaArraySchema,
});

interface UtilityRuleFields {
    setting_utility_mode: boolean;
    duration?: number;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    setting_file_upload: string;
}

const hasStepDuration = (step: UtilityRuleFields): boolean => step.setting_utility_mode || (step.duration ?? 0) >= 1;

const hasUtilityOutput = (step: UtilityRuleFields): boolean =>
    !step.setting_utility_mode ||
    step.setting_remarks ||
    step.setting_form_submit ||
    step.setting_file_upload !== 'DISABLED';

const stepCreateSchema = z
    .discriminatedUnion('type', [normalStepFieldsSchema, linkStepFieldsSchema])
    .refine((step) => step.type !== 'LINK' || step.setting_independent_form || !step.setting_computed_columns, {
        message: 'Computed columns require Independent Form.',
        path: ['setting_computed_columns'],
    })
    .refine((step) => step.type !== 'LINK' || step.setting_computed_columns || step.formula_data.length === 0, {
        message: 'Turn on Computed Columns first.',
        path: ['formula_data'],
    })
    .refine((step) => step.type !== 'STEP' || !step.setting_form_submit || step.form_links.length > 0, {
        message: 'Add at least one form link.',
        path: ['form_links'],
    })
    .refine((step) => step.type !== 'STEP' || step.setting_form_submit || step.form_links.length === 0, {
        message: 'Turn on Form Submit first.',
        path: ['form_links'],
    })
    .refine((step) => step.type !== 'LINK' || !step.setting_independent_form || !step.setting_forward_uploads, {
        message: 'Turn off Independent Form to forward uploads.',
        path: ['setting_forward_uploads'],
    })
    .refine((step) => step.type !== 'STEP' || hasStepDuration(step), {
        message: 'Minimum duration is 1 minute.',
        path: ['duration'],
    })
    .refine((step) => step.type !== 'STEP' || hasUtilityOutput(step), {
        message: 'Enable remarks, form submit or file upload.',
        path: ['setting_remarks'],
    })
    .refine(
        (step) =>
            step.type !== 'STEP' || step.setting_yes_action !== 'CONTINUE_JUMP' || !!step.setting_yes_jump_step_id,
        { message: 'Yes Step is required.', path: ['setting_yes_jump_step_id'] },
    )
    .refine(
        (step) => step.type !== 'STEP' || step.setting_no_action !== 'CONTINUE_JUMP' || !!step.setting_no_jump_step_id,
        { message: 'No Step is required.', path: ['setting_no_jump_step_id'] },
    )
    .refine(
        (step) =>
            step.type !== 'STEP' ||
            !step.setting_choose_doer ||
            step.setting_skip_action !== 'CONTINUE_JUMP' ||
            !!step.setting_skip_jump_step_id,
        { message: 'Skip Step is required.', path: ['setting_skip_jump_step_id'] },
    );
export const iStepCreate: ValidationSchema = { schema: stepCreateSchema, type: 'body' };
export const iStepUpdate: ValidationSchema = iStepCreate;

const stepReorderSchema = z.object({
    step_a_id: z.string().cuid(),
    step_b_id: z.string().cuid(),
    expected_step_ids: z.array(z.string().cuid()).min(2).max(MAX_STEPS_PER_BLUEPRINT),
});
export const iStepSwap: ValidationSchema = { schema: stepReorderSchema, type: 'body' };
export const iStepMove: ValidationSchema = iStepSwap;

const PHONE_REGEX = /^\d{10}$/;

const importDoerStepSchema = normalStepFieldsSchema
    .omit({
        doer_ids: true,
        setting_yes_jump_step_id: true,
        setting_no_jump_step_id: true,
        setting_skip_jump_step_id: true,
    })
    .extend({
        doer_phones: z
            .array(z.string().regex(PHONE_REGEX))
            .min(1, 'At least one doer required.')
            .max(10, 'Max 10 doers per step.'),
        type: normalStepFieldsSchema.shape.type.removeDefault(),
        setting_form_submit: normalStepFieldsSchema.shape.setting_form_submit.removeDefault(),
        form_links: normalStepFieldsSchema.shape.form_links.removeDefault(),
        setting_utility_mode: normalStepFieldsSchema.shape.setting_utility_mode.removeDefault(),
        setting_skip_action: normalStepFieldsSchema.shape.setting_skip_action.removeDefault(),
        setting_yes_jump_step_position: z.number().int().min(0).nullable(),
        setting_no_jump_step_position: z.number().int().min(0).nullable(),
        setting_skip_jump_step_position: z.number().int().min(0).nullable(),
    });

const importLinkStepSchema = linkStepFieldsSchema.omit({ link_blueprint_id: true }).extend({
    setting_forward_uploads: linkStepFieldsSchema.shape.setting_forward_uploads.removeDefault(),
    link_index: z.number().int().min(0),
});

const importStepSchema = z
    .discriminatedUnion('type', [importDoerStepSchema, importLinkStepSchema])
    .refine((step) => step.type !== 'LINK' || step.setting_independent_form || !step.setting_computed_columns, {
        message: 'Computed columns require Independent Form.',
        path: ['setting_computed_columns'],
    })
    .refine((step) => step.type !== 'LINK' || step.setting_computed_columns || step.formula_data.length === 0, {
        message: 'Turn on Computed Columns first.',
        path: ['formula_data'],
    })
    .refine((step) => step.type !== 'STEP' || !step.setting_form_submit || step.form_links.length > 0, {
        message: 'Add at least one form link.',
        path: ['form_links'],
    })
    .refine((step) => step.type !== 'STEP' || step.setting_form_submit || step.form_links.length === 0, {
        message: 'Turn on Form Submit first.',
        path: ['form_links'],
    })
    .refine((step) => step.type !== 'LINK' || !step.setting_independent_form || !step.setting_forward_uploads, {
        message: 'Turn off Independent Form to forward uploads.',
        path: ['setting_forward_uploads'],
    })
    .refine((step) => step.type !== 'STEP' || hasStepDuration(step), {
        message: 'Minimum duration is 1 minute.',
        path: ['duration'],
    })
    .refine((step) => step.type !== 'STEP' || hasUtilityOutput(step), {
        message: 'Enable remarks, form submit or file upload.',
        path: ['setting_remarks'],
    });

const importBlueprintItemSchema = createSchema.extend({
    steps: z.array(importStepSchema).max(MAX_STEPS_PER_BLUEPRINT),
});

const importSchema = z.array(importBlueprintItemSchema).min(1).max(MAX_BLUEPRINTS);
export const iImport: ValidationSchema = { schema: importSchema, type: 'body' };

export type StepParam = z.infer<typeof stepParamSchema>;
export type FormField = z.infer<typeof formFieldSchema>;
export type StepFormLink = z.infer<typeof stepFormLinkSchema>;
export type FormulaField = z.infer<typeof formulaFieldSchema>;
export type CreateBody = z.infer<typeof createSchema>;
export type UpdateBody = z.infer<typeof updateSchema>;
export type FormUpdateBody = z.infer<typeof formUpdateSchema>;
export type NormalStepFields = z.infer<typeof normalStepFieldsSchema>;
export type LinkStepFields = z.infer<typeof linkStepFieldsSchema>;
export type StepCreateBody = z.infer<typeof stepCreateSchema>;
export type ImportBody = z.infer<typeof importSchema>;
export type ImportBlueprintItem = z.infer<typeof importBlueprintItemSchema>;
export type ImportStepItem = z.infer<typeof importStepSchema>;
export type StepSwapBody = z.infer<typeof stepReorderSchema>;
export type StepMoveBody = z.infer<typeof stepReorderSchema>;
