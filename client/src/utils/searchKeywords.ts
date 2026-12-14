import { matchesSearchFields } from '@shared/search-match';

export { exactSearchField, matchesSearchFields, searchKeywords } from '@shared/search-match';

export const matchesSearch = (keywords: readonly string[], ...values: unknown[]): boolean =>
    matchesSearchFields(keywords, values);
