import { FORM_OPTIONS_MAX, locationResponseLabels } from '@shared/form-location';
import type { FormFieldConfig, FormFieldType } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { FORM_TEXT_MAX_CHARS, groupIndicesByRow } from 'components/FormEngine/FormEngine.model';
import { UNIT_MAX_VALUE } from 'components/FormEngine/duration';
import { OPTION_MAX_CHARS } from './FormFieldDialog.model';

export const MAX_FORM_FIELDS = 10;
export const LABEL_MAX_CHARS = 25;
export const ERROR_MAX_CHARS = 200;
export const REGEX_MAX_CHARS = 300;
export const HINT_MAX_CHARS = 100;

export const ALLOWED_TYPES: FormFieldType[] = [
    'text',
    'number',
    'options',
    'photos',
    'documents',
    'duration',
    'serial',
    'location',
];
export const MAX_FIELDS_PER_ROW = 3;

const COUNTED_TYPES: FormFieldType[] = ['text', 'number', 'options', 'location'];
export const countedFieldCount = (fields: FormFieldConfig[]): number =>
    fields.filter((f) => COUNTED_TYPES.includes(f.type)).length;

export const DEFAULT_FORM_TEMPLATE: FormFieldConfig[] = [
    { label: 'Name', type: 'text', required: true, row: 1, min: 1, max: FORM_TEXT_MAX_CHARS },
];

const DRAGGABLE_TYPES: FormFieldType[] = ['text', 'number', 'options', 'location'];
export const isDraggableField = (field: FormFieldConfig): boolean => DRAGGABLE_TYPES.includes(field.type);

export const nextRow = (fields: FormFieldConfig[]): number => {
    const rows = fields.map((f) => f.row).filter((r): r is number => typeof r === 'number');
    return rows.length > 0 ? Math.max(...rows) + 1 : 1;
};

export const uniqueFieldLabel = (base: string, fields: FormFieldConfig[]): string => {
    const labels = new Set(fields.map((f) => f.label));
    let n = 1;
    while (labels.has(`${base} ${n}`)) n += 1;
    return `${base} ${n}`;
};

export function detachField(fields: FormFieldConfig[], draggedIndex: number): FormFieldConfig[] {
    const dragged = fields[draggedIndex];
    if (!dragged || !isDraggableField(dragged)) return fields;

    const rest = fields.filter((_, i) => i !== draggedIndex);
    return [...rest, { ...dragged, row: nextRow(rest) }];
}

export function moveFieldToSlot(
    fields: FormFieldConfig[],
    draggedIndex: number,
    targetRow: number,
    targetSlot: number,
): FormFieldConfig[] {
    const dragged = fields[draggedIndex];
    if (!dragged || !isDraggableField(dragged)) return fields;

    const rest = fields.filter((_, i) => i !== draggedIndex);
    const groups = groupIndicesByRow(rest);
    const targetGroup = groups.find((g) => rest[g[0]]!.row === targetRow) ?? [];
    const insertAt =
        targetGroup[targetSlot] ?? (targetGroup.length > 0 ? targetGroup[targetGroup.length - 1]! + 1 : rest.length);

    const result = [...rest];
    result.splice(insertAt, 0, { ...dragged, row: targetRow });

    const updatedGroup = groupIndicesByRow(result).find((g) => result[g[0]]!.row === targetRow) ?? [];
    if (updatedGroup.length > MAX_FIELDS_PER_ROW) {
        const overflowRow = nextRow(result);
        updatedGroup.slice(MAX_FIELDS_PER_ROW).forEach((idx) => {
            result[idx] = { ...result[idx]!, row: overflowRow };
        });
    }

    return result;
}

export function swapFieldInSlot(
    fields: FormFieldConfig[],
    draggedIndex: number,
    targetIndex: number,
): FormFieldConfig[] {
    if (draggedIndex === targetIndex) return fields;
    const dragged = fields[draggedIndex];
    const target = fields[targetIndex];
    if (!dragged || !target || !isDraggableField(dragged) || !isDraggableField(target)) return fields;

    const result = [...fields];
    result[draggedIndex] = { ...target, row: dragged.row };
    result[targetIndex] = { ...dragged, row: target.row };
    return result;
}

export function moveGroupBeforeIndex(
    fields: FormFieldConfig[],
    draggedIndices: number[],
    beforeIndex: number,
): FormFieldConfig[] {
    if (draggedIndices.length === 0 || draggedIndices.includes(beforeIndex)) return fields;
    const excluded = new Set(draggedIndices);
    const draggedFields = draggedIndices.map((i) => fields[i]!);

    const rest = fields.filter((_, i) => !excluded.has(i));
    const targetField = fields[beforeIndex];
    const insertAt = targetField ? rest.indexOf(targetField) : rest.length;

    const result = [...rest];
    result.splice(insertAt === -1 ? rest.length : insertAt, 0, ...draggedFields);
    return result;
}

export function swapGroupWithGroup(
    fields: FormFieldConfig[],
    draggedIndices: number[],
    targetIndices: number[],
): FormFieldConfig[] {
    if (draggedIndices.length === 0 || targetIndices.length === 0) return fields;
    if (draggedIndices.some((i) => targetIndices.includes(i))) return fields;

    const draggedStart = Math.min(...draggedIndices);
    const targetStart = Math.min(...targetIndices);
    const draggedFields = draggedIndices.map((i) => fields[i]!);
    const targetFields = targetIndices.map((i) => fields[i]!);
    const excluded = new Set([...draggedIndices, ...targetIndices]);

    const countBefore = (originalIndex: number) => {
        let count = 0;
        for (let i = 0; i < originalIndex; i++) {
            if (!excluded.has(i)) count++;
        }
        return count;
    };

    const targetInsertAt = countBefore(draggedStart);
    const draggedInsertAt = countBefore(targetStart);

    const result = fields.filter((_, i) => !excluded.has(i));
    if (draggedStart < targetStart) {
        result.splice(draggedInsertAt, 0, ...draggedFields);
        result.splice(targetInsertAt, 0, ...targetFields);
    } else {
        result.splice(targetInsertAt, 0, ...targetFields);
        result.splice(draggedInsertAt, 0, ...draggedFields);
    }
    return result;
}

interface ValidationResult {
    error?: string;
}

export function validateForm(
    fields: FormFieldConfig[],
    requiresDuration: boolean,
    requiresSerial: boolean = false,
    reservedLabels: string[] = [],
): ValidationResult {
    if (fields.every((f) => f.type === 'duration' || f.type === 'serial')) {
        return { error: 'At least one field is required.' };
    }
    if (countedFieldCount(fields) > MAX_FORM_FIELDS) {
        return { error: `Maximum ${MAX_FORM_FIELDS} text, number, options, or location fields allowed.` };
    }

    let photoFieldCount = 0;
    let documentFieldCount = 0;
    let durationFieldCount = 0;
    let serialFieldCount = 0;
    const labels = fields.flatMap((field) =>
        field.type === 'location' ? [field.label, ...locationResponseLabels(field)] : [field.label],
    );
    if (new Set(labels).size !== labels.length) return { error: 'Form response labels must be unique.' };
    const seenLabels = new Set<string>();

    for (let i = 0; i < fields.length; i++) {
        const entry = fields[i];
        const prefix = `Field ${i + 1}:`;

        if (entry.type === 'photos') {
            photoFieldCount++;
            if (photoFieldCount > 1) return { error: `${prefix} only one "photos" field is allowed.` };
        }
        if (entry.type === 'documents') {
            documentFieldCount++;
            if (documentFieldCount > 1) return { error: `${prefix} only one "documents" field is allowed.` };
        }
        if (entry.type === 'duration') {
            durationFieldCount++;
            if (durationFieldCount > 1) return { error: `${prefix} only one "duration" field is allowed.` };
        }
        if (entry.type === 'serial') {
            serialFieldCount++;
            if (serialFieldCount > 1) return { error: `${prefix} only one "serial" field is allowed.` };
        }

        if (!entry.label || entry.label.trim().length === 0) {
            return { error: `${prefix} "label" is required and must be a non-empty string.` };
        }
        if (entry.label.length > LABEL_MAX_CHARS) {
            return { error: `${prefix} "label" must be at most ${LABEL_MAX_CHARS} characters.` };
        }
        if (seenLabels.has(entry.label)) {
            return { error: `${prefix} duplicate label "${entry.label}".` };
        }
        if (reservedLabels.includes(entry.label)) {
            return { error: `${prefix} label "${entry.label}" is already used by a linked step's computed column.` };
        }
        seenLabels.add(entry.label);
        if (!ALLOWED_TYPES.includes(entry.type)) {
            return { error: `${prefix} "type" must be one of: ${ALLOWED_TYPES.join(', ')}.` };
        }
        if ((entry.type === 'duration' || entry.type === 'serial') && entry.required !== true) {
            return { error: `${prefix} "${entry.type}" fields must have "required": true.` };
        }
        if (entry.type === 'text' && entry.min === undefined) {
            return { error: `${prefix} "text" fields must have a "min" value.` };
        }
        if (entry.type === 'text' && entry.max === undefined) {
            return { error: `${prefix} "text" fields must have a "max" value.` };
        }
        if (entry.type === 'text' && (entry.max ?? 0) > FORM_TEXT_MAX_CHARS) {
            return { error: `${prefix} "max" cannot exceed ${FORM_TEXT_MAX_CHARS} for a text field.` };
        }
        if (entry.type === 'number' && entry.minLength === undefined) {
            return { error: `${prefix} "number" fields must have a "minLength" value.` };
        }
        if (entry.type === 'number' && entry.maxLength === undefined) {
            return { error: `${prefix} "number" fields must have a "maxLength" value.` };
        }
        if (entry.decimal !== undefined && (entry.type !== 'number' || typeof entry.decimal !== 'boolean')) {
            return { error: `${prefix} "decimal" must be a boolean on number fields.` };
        }
        const allowDecimals = entry.type === 'number' && entry.decimal === true;
        for (const key of ['min', 'max'] as const) {
            const value = entry[key];
            if (value !== undefined && !(allowDecimals ? Number.isFinite(value) : Number.isInteger(value))) {
                return { error: `${prefix} "${key}" must be a ${allowDecimals ? 'number' : 'whole number'}.` };
            }
        }
        if (entry.min !== undefined && entry.max !== undefined && entry.min > entry.max) {
            return { error: `${prefix} "min" cannot be greater than "max".` };
        }
        if (entry.minLength !== undefined && entry.maxLength !== undefined && entry.minLength > entry.maxLength) {
            return { error: `${prefix} "minLength" cannot be greater than "maxLength".` };
        }
        if (
            entry.regex !== undefined &&
            (entry.type === 'duration' || entry.type === 'serial' || entry.type === 'number')
        ) {
            return { error: `${prefix} "${entry.type}" fields cannot use "regex".` };
        }
        if (
            entry.regex !== undefined &&
            (typeof entry.regex !== 'string' || entry.regex.length < 1 || entry.regex.length > REGEX_MAX_CHARS)
        ) {
            return { error: `${prefix} "regex" must be 1 to ${REGEX_MAX_CHARS} characters.` };
        }
        if (
            entry.error !== undefined &&
            (typeof entry.error !== 'string' || entry.error.length < 1 || entry.error.length > ERROR_MAX_CHARS)
        ) {
            return { error: `${prefix} "error" must be 1 to ${ERROR_MAX_CHARS} characters.` };
        }
        if (
            entry.hint !== undefined &&
            (typeof entry.hint !== 'string' || entry.hint.length < 1 || entry.hint.length > HINT_MAX_CHARS)
        ) {
            return { error: `${prefix} "hint" must be 1 to ${HINT_MAX_CHARS} characters.` };
        }
        if (
            entry.location_parts !== undefined &&
            (entry.type !== 'location' ||
                !entry.location_parts ||
                typeof entry.location_parts !== 'object' ||
                Array.isArray(entry.location_parts) ||
                !Object.values(entry.location_parts).some((enabled) => enabled === true) ||
                Object.entries(entry.location_parts).some(
                    ([key, value]) => !['coordinates', 'city', 'area'].includes(key) || typeof value !== 'boolean',
                ))
        ) {
            return { error: `${prefix} choose at least one location value.` };
        }
        if (entry.type === 'options' && Array.isArray(entry.options) && entry.options.length > FORM_OPTIONS_MAX) {
            return { error: `${prefix} no more than ${FORM_OPTIONS_MAX} options are allowed.` };
        }
        if (entry.type === 'options' && (!Array.isArray(entry.options) || entry.options.length === 0)) {
            return { error: `${prefix} "options" type requires a non-empty "options" array.` };
        }
        if (
            Array.isArray(entry.options) &&
            entry.options.some((option) =>
                typeof option === 'string'
                    ? option.length < 1 || option.length > OPTION_MAX_CHARS
                    : !Number.isFinite(option),
            )
        ) {
            return { error: `${prefix} each option must be 1 to ${OPTION_MAX_CHARS} characters.` };
        }
        if (entry.default !== undefined) {
            if (
                entry.type === 'photos' ||
                entry.type === 'documents' ||
                entry.type === 'serial' ||
                entry.type === 'location'
            ) {
                return { error: `${prefix} "${entry.type}" fields cannot use "default".` };
            }
            if (entry.type === 'text' && typeof entry.default !== 'string') {
                return { error: `${prefix} "text" fields must have a string "default".` };
            }
            if (
                entry.type === 'text' &&
                typeof entry.default === 'string' &&
                entry.default.length > FORM_TEXT_MAX_CHARS
            ) {
                return { error: `${prefix} "default" cannot exceed ${FORM_TEXT_MAX_CHARS} characters.` };
            }
            if (
                entry.type === 'number' &&
                !(allowDecimals ? Number.isFinite(entry.default) : Number.isInteger(entry.default))
            ) {
                return { error: `${prefix} "default" must be a ${allowDecimals ? 'number' : 'whole number'}.` };
            }
            if (entry.type === 'duration') {
                const d = entry.default;
                const [unit, amount] = Array.isArray(d) ? d : [undefined, undefined];
                const max = typeof unit === 'string' ? (UNIT_MAX_VALUE as Record<string, number>)[unit] : undefined;
                const isValidDefault =
                    Array.isArray(d) &&
                    d.length === 2 &&
                    max !== undefined &&
                    typeof amount === 'number' &&
                    Number.isInteger(amount) &&
                    amount >= 1 &&
                    amount <= max;
                if (!isValidDefault) {
                    return {
                        error: `${prefix} "duration" fields must have a ["MINUTES"|"HOURS"|"DAYS", value] "default" within range.`,
                    };
                }
            }
            if (entry.type === 'options') {
                const allowed = (entry.options ?? []).map((o) => String(o));
                if (!allowed.includes(String(entry.default))) {
                    return { error: `${prefix} "default" must be one of the field's "options".` };
                }
            }
        }
        if (entry.row !== undefined) {
            if (entry.type === 'photos' || entry.type === 'documents') {
                return { error: `${prefix} "${entry.type}" fields cannot use "row".` };
            }
            if (!Number.isInteger(entry.row) || entry.row < 1) {
                return { error: `${prefix} "row" must be a positive integer.` };
            }
        }
    }

    const rowCounts = new Map<number, number>();
    for (const field of fields) {
        if (typeof field.row !== 'number') continue;
        rowCounts.set(field.row, (rowCounts.get(field.row) ?? 0) + 1);
    }
    for (const [row, count] of rowCounts) {
        if (count > MAX_FIELDS_PER_ROW) {
            return { error: `Row ${row} has ${count} fields; a row can have at most ${MAX_FIELDS_PER_ROW}.` };
        }
    }
    const durationRow = fields.find((f) => f.type === 'duration')?.row;
    if (typeof durationRow === 'number' && (rowCounts.get(durationRow) ?? 0) > 1) {
        return { error: `Row ${durationRow} has a "duration" field; it must be alone in its row.` };
    }

    if (requiresDuration && durationFieldCount === 0) {
        return { error: 'A "duration" field is required while Additional Duration is enabled on a step.' };
    }
    if (!requiresDuration && durationFieldCount > 0) {
        return { error: 'Remove the "duration" field, or enable Additional Duration on a step first.' };
    }
    if (requiresSerial && serialFieldCount === 0) {
        return { error: 'A "serial" field is required while Independent Form is enabled.' };
    }
    if (!requiresSerial && serialFieldCount > 0) {
        return { error: 'Remove the "serial" field, or enable Independent Form on the linking step first.' };
    }

    return {};
}

const LEGACY_TEXT_MIN = 1;
const LEGACY_NUMBER_MIN_LENGTH = 1;
const LEGACY_NUMBER_MAX_LENGTH = 25;

export function backfillLegacyFieldBounds(fields: FormFieldConfig[]): FormFieldConfig[] {
    return fields.map((f) => {
        if (f.type === 'text') {
            return { ...f, min: f.min ?? LEGACY_TEXT_MIN, max: f.max ?? FORM_TEXT_MAX_CHARS };
        }
        if (f.type === 'number') {
            return {
                ...f,
                minLength: f.minLength ?? LEGACY_NUMBER_MIN_LENGTH,
                maxLength: f.maxLength ?? LEGACY_NUMBER_MAX_LENGTH,
            };
        }
        return f;
    });
}

export const FORM_EXPORT_VERSION = 1;
export const FORM_IMPORT_EXTENSION = '.form.json';

export interface FormExportFile {
    version: number;
    fields: FormFieldConfig[];
}

export function buildFormExport(fields: FormFieldConfig[]): FormExportFile {
    return { version: FORM_EXPORT_VERSION, fields: backfillLegacyFieldBounds(fields) };
}

export function downloadFormExport(file: FormExportFile): void {
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${Date.now()}${FORM_IMPORT_EXTENSION}`;
    a.click();
    URL.revokeObjectURL(url);
}

export function isFormFieldList(fields: unknown): fields is FormFieldConfig[] {
    return (
        Array.isArray(fields) &&
        fields.length > 0 &&
        fields.every((field) => typeof field?.label === 'string' && ALLOWED_TYPES.includes(field.type))
    );
}

export async function parseFormImportFile(file: File): Promise<FormExportFile> {
    if (!file.name.endsWith(FORM_IMPORT_EXTENSION)) {
        throw new Error(`Please choose a "${FORM_IMPORT_EXTENSION}" file.`);
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(await file.text());
    } catch {
        throw new Error('File is not valid JSON.');
    }
    const fields = (parsed as Partial<FormExportFile> | null)?.fields;
    if (!isFormFieldList(fields)) {
        throw new Error('Not a valid form export.');
    }
    return parsed as FormExportFile;
}

function sanitizeImportedFields(fields: FormFieldConfig[]): FormFieldConfig[] {
    const kept: FormFieldConfig[] = [];
    let photosKept = false;
    let documentsKept = false;
    let countedKept = 0;
    const seenLabels = new Set<string>();

    for (const field of fields) {
        if (field.type === 'photos') {
            if (photosKept) continue;
            photosKept = true;
        } else if (field.type === 'documents') {
            if (documentsKept) continue;
            documentsKept = true;
        } else if (COUNTED_TYPES.includes(field.type)) {
            if (countedKept >= MAX_FORM_FIELDS) continue;
            countedKept += 1;
        }

        const normalized: FormFieldConfig =
            field.type === 'photos' || field.type === 'documents' ? { ...field, row: undefined } : field;

        const label = seenLabels.has(normalized.label) ? uniqueFieldLabel(normalized.label, kept) : normalized.label;
        seenLabels.add(label);
        kept.push(label === normalized.label ? normalized : { ...normalized, label });
    }

    const rowGroups = new Map<number, number[]>();
    kept.forEach((f, i) => {
        if (typeof f.row !== 'number') return;
        if (!rowGroups.has(f.row)) rowGroups.set(f.row, []);
        rowGroups.get(f.row)!.push(i);
    });
    let overflowRow = Math.max(0, ...[...rowGroups.keys()]) + 1;
    for (const indices of rowGroups.values()) {
        if (indices.length <= MAX_FIELDS_PER_ROW) continue;
        indices.slice(MAX_FIELDS_PER_ROW).forEach((idx) => {
            kept[idx] = { ...kept[idx], row: overflowRow };
            overflowRow += 1;
        });
    }

    return kept;
}

export function applyImportedForm(
    imported: FormFieldConfig[],
    current: FormFieldConfig[],
    requiresDuration: boolean,
    requiresSerial: boolean,
): FormFieldConfig[] {
    const normalized = backfillLegacyFieldBounds(imported);
    const importedDuration = normalized.find((f) => f.type === 'duration');
    const importedSerial = normalized.find((f) => f.type === 'serial');
    const editable = normalized.filter((f) => f.type !== 'duration' && f.type !== 'serial');

    const sanitized = sanitizeImportedFields(editable);

    const currentDuration = current.find((f) => f.type === 'duration');
    const currentSerial = current.find((f) => f.type === 'serial');

    if (requiresDuration && currentDuration) {
        const merged = importedDuration
            ? {
                  ...currentDuration,
                  label: importedDuration.label,
                  default: importedDuration.default ?? currentDuration.default,
              }
            : currentDuration;
        sanitized.push({ ...merged, row: nextRow(sanitized) });
    }
    if (requiresSerial && currentSerial) {
        const merged = importedSerial ? { ...currentSerial, label: importedSerial.label } : currentSerial;
        sanitized.push({ ...merged, row: nextRow(sanitized) });
    }

    return sanitized;
}
