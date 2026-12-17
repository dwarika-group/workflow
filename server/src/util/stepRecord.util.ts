import type { Prisma } from '@prisma/client';

export type StepRecordType = 'FORMULA' | 'FORM_LINK';

export interface StepRecord {
    name: string;
    data: string;
    type: StepRecordType;
}

export interface StepFormulaEntry {
    label: string;
    formula: string;
}

export interface StepFormLinkEntry {
    label: string;
    form: string;
}

export const STEP_RECORD_SELECT = {
    select: { name: true, data: true, type: true },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
} satisfies Prisma.PipelineBlueprintStepRecordFindManyArgs;

export const toFormulaData = (records: readonly StepRecord[] | null | undefined): StepFormulaEntry[] =>
    (records ?? []).filter(({ type }) => type === 'FORMULA').map(({ name, data }) => ({ label: name, formula: data }));

export const toFormLinks = (records: readonly StepRecord[] | null | undefined): StepFormLinkEntry[] =>
    (records ?? []).filter(({ type }) => type === 'FORM_LINK').map(({ name, data }) => ({ label: name, form: data }));

export const toStepRecords = (
    formulas: readonly StepFormulaEntry[] = [],
    formLinks: readonly StepFormLinkEntry[] = [],
    start = Date.now(),
): (StepRecord & { created_at: Date })[] =>
    [
        ...formulas.map(({ label, formula }): StepRecord => ({ name: label, data: formula, type: 'FORMULA' })),
        ...formLinks.map(({ label, form }): StepRecord => ({ name: label, data: form, type: 'FORM_LINK' })),
    ].map((record, index) => ({ ...record, created_at: new Date(start + index) }));
