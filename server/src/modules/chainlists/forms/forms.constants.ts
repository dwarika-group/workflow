import { encodeSearchCacheTerm } from 'util/search.util';

const role = (isWrite: boolean) => (isWrite ? 'write' : 'read');

export const FORMS_LIST_KEY = (isWrite: boolean, employeeId: string, order: string): string =>
    `v1:chainlists:forms:list:${role(isWrite)}:${employeeId}:${order}`;
export const FORMS_SEARCH_KEY = (
    isWrite: boolean,
    employeeId: string,
    order: string,
    terms: readonly string[],
): string =>
    `v1:chainlists:forms:search:${role(isWrite)}:${employeeId}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const FORMS_ITEM_KEY = (cardId: string): string => `v1:chainlists:forms:item:${cardId}`;
