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

export const PUBLIC_FORM_METADATA_KEY = (projectId: string, blueprintId: string): string =>
    `v1:chainlists:forms:metadata:${projectId}:${blueprintId}`;
export const PUBLIC_FORM_DEFINITION_KEY = (blueprintId: string): string =>
    `v1:chainlists:forms:definition:${blueprintId}`;
export const FORMS_PATTERN = 'v1:chainlists:forms:*';
export const FORMS_PROJECT_PATTERNS = [
    'v1:chainlists:forms:list:*',
    'v1:chainlists:forms:search:*',
    'v1:chainlists:forms:item:*',
    'v1:chainlists:forms:metadata:*',
];
export const FORMS_SEARCHES_PATTERN = 'v1:chainlists:forms:search:*';
