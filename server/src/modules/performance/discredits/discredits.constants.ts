import { encodeSearchCacheTerm } from 'util/search.util';

export const DISCREDIT_ORDERS = ['NEWEST', 'OLDEST'] as const;

export const DISCREDITS_LIST_KEY = (deducteeId: string, order: string): string =>
    `v1:performance:discredits:list:${deducteeId}:${order}`;
export const DISCREDITS_SEARCH_KEY = (deducteeId: string, order: string, terms: readonly string[]): string =>
    `v1:performance:discredits:search:${deducteeId}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const DISCREDITS_EMPLOYEE_SEARCH_PATTERN = (deducteeId: string): string =>
    `v1:performance:discredits:search:${deducteeId}:*`;
export const DISCREDIT_ITEM_KEY = (id: string): string => `v1:performance:discredits:item:${id}`;

export const LIST_SELECT = {
    id: true,
    deductor_id: true,
    deductee_id: true,
    note: true,
    points: true,
    created_at: true,
    updated_at: true,
};
