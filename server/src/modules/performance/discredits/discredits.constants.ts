import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';

export const DISCREDIT_IDS_KEY = (employeeId: string): string => `discredits:list:${employeeId}`;
export const DISCREDIT_KEY = (id: string): string => `discredits:${id}`;
export { REDIS_TTL, PAGE_SIZE };

export const SEARCH_IDS_KEY = (employeeId: string, term: string, order: string, year: number | null): string =>
    `discredits:search:${employeeId}:${order}:${year ?? 'all'}:${encodeSearchCacheTerm(term)}`;
export const SEARCH_EMPLOYEE_PATTERN = (employeeId: string): string => `discredits:search:${employeeId}:*`;

export const LIST_SELECT = {
    id: true,
    employee_id: true,
    employee: {
        select: {
            name: true,
            avatar_url: true,
            designation: true,
            department: true,
        },
    },
    note: true,
    points: true,
    created_at: true,
    updated_at: true,
};
