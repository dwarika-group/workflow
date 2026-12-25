import path from 'path';
import { encodeSearchCacheTerm } from 'util/search.util';
import type { DeviceOrder } from './devices.validation';

export const SYSTEM_DEVICE_ID = 'c000000000000000000000000';

export const DEVICE_ORDERS = ['ASC', 'DSC'] as const satisfies readonly DeviceOrder[];

export const DEVICES_LIST_KEY = (order: DeviceOrder): string => `v1:attendance:devices:list:${order}`;

export const DEVICES_SEARCH_KEY = (order: DeviceOrder, terms: readonly string[]): string =>
    `v1:attendance:devices:search:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

export const DEVICES_SEARCH_PATTERN = 'v1:attendance:devices:search:*';

export const DEVICE_ITEM_KEY = (id: string): string => `v1:attendance:devices:item:${id}`;

export const DEVICE_SCREENSAVERS_LIST_KEY = (deviceId: string): string =>
    `v1:attendance:devices:screensavers:list:${deviceId}`;

export const DEVICE_SCREENSAVER_ITEM_KEY = (id: string): string => `v1:attendance:devices:screensavers:item:${id}`;

export const DEVICE_SCREENSAVER_SELECT = { id: true, name: true, data: true };

export const DEVICE_SCREENSAVER_ORDER = [{ created_at: 'asc' as const }, { id: 'asc' as const }];

export const DEVICE_SELECT = {
    id: true,
    name: true,
    timezone: true,
    status: true,
    created_at: true,
};

export const DEVICE_PAIR_KEY = (id: string): string => `v1:attendance:devices:pair:${id}`;

export const DEVICE_REFRESH_TOKEN_KEY = (id: string): string => `v1:attendance:devices:token:refresh:${id}`;

export const DEVICE_PAIR_CODE_TTL = 300;

export const DEVICE_PAIR_KEY_TTL = 600;

export const DEVICE_ROOM = (id: string): string => `attendance:device:${id}`;

export const DEVICE_VITALS_ROOM = (id: string): string => `attendance:device:vitals:${id}`;

export const DEVICE_VITALS_TIMEOUT = 5_000;

export const DEVICE_LOGS_ROOM = (id: string): string => `attendance:device:logs:${id}`;

export const DEVICE_LOGS_BATCH_MAX = 500;

export const DEVICE_LOG_LINE_MAX = 4_000;

export const DEVICE_VITALS_FACES_MAX = 20;

export const DEVICE_ACTIVITY_KEY = (id: string): string => `v1:attendance:devices:activity:${id}`;

export const DEVICE_PUNCH_LOCK = (employeeId: string): string => `attendance-punch:${employeeId}`;

export const DEVICE_PUNCH_BATCH_MAX = 100;

/** The attendance app CI builds and publishes to the bucket's attendance folder. */
export const DEVICE_APP = {
    key: 'attendance/device.apk',
    contentType: 'application/vnd.android.package-archive',
} as const;

/** Where the app lives when the server runs without blob storage. */
export const DEVICE_APP_PATH = path.join(__dirname, '../../../../uploads', DEVICE_APP.key);
