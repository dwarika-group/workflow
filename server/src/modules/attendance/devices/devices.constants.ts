export const SYSTEM_DEVICE_ID = 'c000000000000000000000000';
export const SYSTEM_DEVICE_SERIAL = 'SYSTEM';
export const SYSTEM_DEVICE_MAC = '00:00:00:00:00:00';

export const DEVICES_REVISION_KEY = 'attendance:devices:revision';
export const DEVICES_LIST_KEY = (revision: string): string => `attendance:devices:list:${revision}`;
export const DEVICE_TIMEZONE_KEY = (id: string, revision: string): string =>
    `attendance:devices:${id}:timezone:${revision}`;
export const DEVICE_BASIC_KEY = (id: string, revision: string): string => `attendance:devices:${id}:basic:${revision}`;
