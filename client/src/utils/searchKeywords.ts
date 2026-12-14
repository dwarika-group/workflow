import { matchesChecklistSearch } from '@shared/checklist-search';

export {
    checklistSearchKeywords,
    checklistSearchKeywords as searchKeywords,
    exactSearchField,
    matchesChecklistSearch,
} from '@shared/checklist-search';

export const matchesSearch = (keywords: readonly string[], ...values: unknown[]): boolean => {
    return matchesChecklistSearch(keywords, values);
};
