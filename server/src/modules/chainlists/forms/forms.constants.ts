import { encodeSearchCacheTerm } from 'util/search.util';

const role = (isWrite: boolean) => (isWrite ? 'write' : 'read');

export const FORMS_LIST_KEY = (isWrite: boolean, employeeId: string): string =>
    `v1:chainlists:forms:list:${role(isWrite)}:${employeeId}`;
export const FORMS_SEARCH_KEY = (isWrite: boolean, employeeId: string, terms: readonly string[]): string =>
    `v1:chainlists:forms:search:${role(isWrite)}:${employeeId}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
