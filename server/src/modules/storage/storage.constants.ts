import { CLOUD_STORAGE_MAX } from 'config/env.config';
import { encodeSearchCacheTerm } from 'util/search.util';
import { storageAmountOptions } from 'util/storageLimits';
import type { ListQuery } from './storage.validation';

type Tab = ListQuery['tab'];
type Order = ListQuery['order'];
type Year = ListQuery['year'];

export const STORAGE_AMOUNTS = storageAmountOptions(CLOUD_STORAGE_MAX);
export const STORAGE_DEFAULT_AMOUNT = STORAGE_AMOUNTS[0]!;

export const STORAGE_FILE = /^\d{26}\.[a-z0-9]{1,10}$/;
export const STORAGE_MIME = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i;
export const STORAGE_MIME_FALLBACK = 'application/octet-stream';

export const STORAGE_LIST_KEY = (tab: Tab, employeeId: string, year: Year, order: Order): string =>
    `v1:storage:${tab}:list:${employeeId}:${year ?? 'throughout'}:${order}`;
export const STORAGE_LIST_PATTERN = (tab: Tab, employeeId: string): string => `v1:storage:${tab}:list:${employeeId}:*`;
export const STORAGE_SEARCH_KEY = (
    tab: Tab,
    employeeId: string,
    year: Year,
    order: Order,
    terms: readonly string[],
): string =>
    `v1:storage:${tab}:search:${employeeId}:${year ?? 'throughout'}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
export const STORAGE_SEARCH_PATTERN = (tab: Tab, employeeId: string): string =>
    `v1:storage:${tab}:search:${employeeId}:*`;
export const STORAGE_SEARCHES_PATTERN = 'v1:storage:*:search:*';
export const STORAGE_ITEM_KEY = (id: string): string => `v1:storage:item:${id}`;

export const STORAGE_FILE_SELECT = {
    id: true,
    employee_id: true,
    name: true,
    mime: true,
    color: true,
    size: true,
    public: true,
    recipients: {
        select: { recipient_id: true },
        orderBy: [{ created_at: 'asc' as const }, { id: 'asc' as const }],
    },
    created_at: true,
    updated_at: true,
};

export const storageAccessSelect = (viewerId: string | null) => ({
    id: true,
    employee_id: true,
    data: true,
    name: true,
    mime: true,
    public: true,
    employee: {
        select: { deleted_at: true, permissions: { where: { name: 'STORAGE' as const }, select: { id: true } } },
    },
    recipients: { where: { recipient_id: viewerId ?? '' }, select: { id: true } },
});

export const STORAGE_QUOTA_SELECT = {
    storage: true,
    deleted_at: true,
    permissions: { where: { name: 'STORAGE' as const }, select: { id: true } },
};
