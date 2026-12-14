import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';
import type { ListQuery } from './broadcasts.validation';

type Order = ListQuery['order'];

export const BROADCAST_LIST_REVISION = 'broadcasts:list:revision';
export const BROADCAST_PEOPLE_SEARCH_REVISION = 'broadcasts:search:people:revision';
export const BROADCAST_SCHEDULE_REVISION = 'broadcasts:schedule:revision';
export const IDS_KEY = (revision: string, order: Order): string => `broadcasts:list:v7:${revision}:${order}`;
export const BROADCAST_KEY = (id: string, revision: string): string => `broadcasts:${id}:v7:${revision}`;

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

export const SEARCH_IDS_KEY = (
    term: string,
    tab: string,
    order: Order,
    revision: string,
    peopleRevision: string,
): string =>
    `broadcasts:search:${SEARCH_CACHE_VERSION}:${revision}:${peopleRevision}:${tab}:${order}:${encodeSearchCacheTerm(term)}`;
