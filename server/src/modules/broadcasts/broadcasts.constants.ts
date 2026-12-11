import { encodeSearchCacheTerm } from 'util/search.util';
import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import type { ListQuery } from './broadcasts.validation';

type Order = ListQuery['order'];

export const IDS_KEY = (year: number, order: Order): string => `broadcasts:list:${year}:${order}`;
export const BROADCAST_SCHEDULE_REVISION = 'broadcasts:schedule:revision';
export const IDS_ALL_PATTERN = 'broadcasts:list:*';
export const BROADCAST_KEY = (id: string): string => `broadcasts:${id}:v6`;
export { REDIS_TTL, PAGE_SIZE };

export const LIST_SELECT = {
    id: true,
    employee_id: true,
    message: true,
    recipients: {
        select: {
            employee_id: true,
        },
    },
    cc_family: true,
    scheduled_at: true,
    executed_at: true,
    frequency: true,
    created_at: true,
};

export const SEARCH_LIST_SELECT = {
    id: true,
    employee_id: true,
    employee: {
        select: {
            name: true,
            department: true,
            designation: true,
            phone: true,
            email: true,
        },
    },
    message: true,
    recipients: {
        select: {
            employee_id: true,
            employee: { select: { name: true, designation: true, department: true } },
        },
    },
    cc_family: true,
    scheduled_at: true,
    executed_at: true,
    frequency: true,
    created_at: true,
};

export const SEARCH_IDS_KEY = (term: string, tab: string, order: Order, year: number | null): string =>
    `broadcasts:search:${tab}:${order}:${year ?? 'all'}:${encodeSearchCacheTerm(term)}`;
export const SEARCH_ALL_PATTERN = 'broadcasts:search:*';
