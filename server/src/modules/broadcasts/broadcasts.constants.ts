import { encodeSearchCacheTerm } from 'util/search.util';
import type { ListQuery } from './broadcasts.validation';

type Order = ListQuery['order'];
type Tab = ListQuery['tab'];

export const BROADCAST_ORDERS = ['NEW', 'OLD'] as const satisfies readonly Order[];
export const BROADCAST_TABS = ['scheduled', 'sent'] as const satisfies readonly Tab[];

export const BROADCASTS_LIST_KEY = (tab: Tab, order: Order): string => `v1:broadcasts:list:${tab}:${order}`;
export const BROADCASTS_SEARCH_KEY = (tab: Tab, order: Order, terms: readonly string[]): string =>
    `v1:broadcasts:search:${tab}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const BROADCASTS_SEARCH_PATTERN = 'v1:broadcasts:search:*';
export const BROADCAST_ITEM_KEY = (id: string): string => `v1:broadcasts:item:${id}`;
export const BROADCASTS_SCHEDULE_KEY = 'v1:broadcasts:list:schedule';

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
