import { evaluateFormReference, evaluateFormulas, isHideDirective, collectHiddenLabels } from 'utils/formula';
import type { FieldResolver, LinkFieldResolver, FormulaFieldValue } from 'utils/formula';
import type { FormulaField } from 'features/chainlists/shared/series/BlueprintItem.types';
import { readFormPrefill } from 'features/chainlists/shared/utility/formPrefill';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import { formTextValue } from 'features/chainlists/shared/utility/formValue';

const isBlank = (data: string | string[]): boolean =>
    Array.isArray(data) ? data.length === 0 || data.every((d) => d.trim() === '') : data.trim() === '';

const numberFromFormData = (value: RowFormField['data']): number =>
    typeof value === 'string' ? Number(value) : Number.NaN;

const toFormulaValue = (field: RowFormField): FormulaFieldValue | undefined => {
    const data = formTextValue(field.data);
    if (isBlank(data)) return undefined;
    if (field.type === 'number') {
        const n = numberFromFormData(field.data);
        return Number.isFinite(n) ? { type: 'number', value: n } : undefined;
    }
    return { type: 'text', value: Array.isArray(data) ? data.join(', ') : data };
};

const buildResolver = (fields: RowFormField[]): FieldResolver => {
    const byLabel = new Map(fields.map((f) => [f.label, f]));
    return (label) => {
        const field = byLabel.get(label);
        return field ? toFormulaValue(field) : undefined;
    };
};

export const mergeLinkFormData = (base: RowFormField[], delta: RowFormField[]): RowFormField[] => {
    const byLabel = new Map(base.map((item) => [item.label, item]));

    for (const item of delta) {
        const current = byLabel.get(item.label);

        if (item.type === 'number') {
            const addend = numberFromFormData(item.data);
            const validAddend = Number.isFinite(addend) ? addend : 0;
            const baseRaw = current && current.type === 'number' ? current.data : '0';
            const baseNum = numberFromFormData(baseRaw);
            const validBase = Number.isFinite(baseNum) ? baseNum : 0;
            if (!current || current.type === 'number') {
                byLabel.set(item.label, { ...item, data: String(validBase + validAddend) });
            }
            continue;
        }

        if (!current) byLabel.set(item.label, item);
    }

    return Array.from(byLabel.values());
};

export const negateFormFields = (items: RowFormField[]): RowFormField[] =>
    items.map((item) => {
        if (item.type !== 'number') return item;
        const n = numberFromFormData(item.data);
        return { ...item, data: String(-(Number.isFinite(n) ? n : 0)) };
    });

export const appendFormulaFields = (
    formulaData: FormulaField[] | null,
    headFields: RowFormField[],
    linkFields: RowFormField[],
    linkFieldsByStep: Map<number, RowFormField[]> = new Map(),
): RowFormField[] => {
    if (!formulaData || formulaData.length === 0 || linkFields.length === 0) return linkFields;

    const valueDefs = formulaData.filter((def) => !isHideDirective(def.formula));

    const resolveHead = buildResolver(headFields);
    const resolveOwnLink = buildResolver(linkFields);
    const resolveLink: LinkFieldResolver = (fieldLabel, step) =>
        step === undefined ? resolveOwnLink(fieldLabel) : buildResolver(linkFieldsByStep.get(step) ?? [])(fieldLabel);
    const hiddenLabels = collectHiddenLabels(formulaData, resolveHead, resolveLink);
    const results = evaluateFormulas(valueDefs, resolveHead, resolveLink);

    const computed: RowFormField[] = valueDefs.map((def) => {
        const result = results.get(def.label);
        return result?.ok
            ? { type: result.type, label: def.label, data: String(result.value) }
            : { type: 'text', label: def.label, data: '—' };
    });

    return [...linkFields, ...computed].filter((f) => !hiddenLabels.has(f.label));
};

export function resolveStepFormUrl(
    form: string,
    headFields: RowFormField[],
    linkFieldsByStep: Map<number, RowFormField[]>,
    position: number,
): URL {
    const url = new URL(form);
    if (!url.search) return url;

    const scalarFields = (fields: RowFormField[]) =>
        fields.filter((field) => field.type !== 'photos' && field.type !== 'documents');
    const resolveHead = buildResolver(scalarFields(headFields));
    const nearestLinkedStep = Math.max(
        0,
        ...[...linkFieldsByStep]
            .filter(([number, fields]) => number <= position && fields.length > 0)
            .map(([number]) => number),
    );
    const resolveLink: LinkFieldResolver = (label, step = nearestLinkedStep) =>
        buildResolver(scalarFields(linkFieldsByStep.get(step) ?? []))(label);

    const params = new URLSearchParams();
    for (const [label, value] of readFormPrefill(url.search)) {
        const result = evaluateFormReference(value, resolveHead, resolveLink);
        if (result === null) params.set(label, value);
        else if (result.ok) params.set(label, String(result.value));
    }
    url.search = params.toString();
    return url;
}
