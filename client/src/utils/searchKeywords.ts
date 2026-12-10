export { checklistSearchKeywords, matchesChecklistSearch } from '../../../server/src/util/checklistSearch';

export const searchKeywords = (query: string): string[] => [
    ...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean)),
];

export const matchesSearch = (keywords: readonly string[], ...values: unknown[]): boolean => {
    const fields = values.flat().flatMap((value) => (value == null ? [] : [String(value).toLowerCase()]));
    return keywords.every((keyword) => fields.some((field) => field.includes(keyword)));
};
