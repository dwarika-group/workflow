import { encodeSearchCacheTerm } from 'util/search.util';
import type { DeviceOrder } from './devices.validation';

export const SYSTEM_DEVICE_ID = 'c000000000000000000000000';

export const DEVICE_ORDERS = ['ASC', 'DSC'] as const satisfies readonly DeviceOrder[];

export const DEVICES_LIST_KEY = (order: DeviceOrder): string => `v1:attendance:devices:list:${order}`;

export const DEVICES_SEARCH_KEY = (order: DeviceOrder, terms: readonly string[]): string =>
    `v1:attendance:devices:search:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

export const DEVICES_SEARCH_PATTERN = 'v1:attendance:devices:search:*';

export const DEVICE_ITEM_KEY = (id: string): string => `v1:attendance:devices:item:${id}`;

export const DEVICE_SELECT = {
    id: true,
    name: true,
    timezone: true,
    created_at: true,
};

export const DEVICE_PAIR_KEY = (id: string): string => `v1:attendance:devices:pair:${id}`;

export const DEVICE_REFRESH_TOKEN_KEY = (id: string): string => `v1:attendance:devices:token:refresh:${id}`;

export const DEVICE_PAIR_CODE_TTL = 300;

export const DEVICE_PAIR_KEY_TTL = 600;

export const DEVICE_ROOM = (id: string): string => `attendance:device:${id}`;

export const DEVICE_PUNCH_LOCK = (employeeId: string): string => `attendance-punch:${employeeId}`;

export const DEVICE_PUNCH_BATCH_MAX = 100;
