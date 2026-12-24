const text = (name: string): string => process.env[name]?.trim() ?? '';

const fail = (name: string, rule: string): never => {
    throw new Error(`${name} ${rule}`);
};

const required = (name: string): string => text(name) || fail(name, 'is required.');

const integer = (name: string, min: number): number => {
    const value = Number(required(name));
    return Number.isSafeInteger(value) && value >= min
        ? value
        : fail(name, `must be a whole number of at least ${min}.`);
};

const flag = (name: string): boolean => {
    const value = text(name);
    if (value === '' || value === 'false') return false;
    return value === 'true' ? true : fail(name, 'must be true or false.');
};

const timeZone = (name: string): string => {
    const value = required(name);
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: value });
        return value;
    } catch {
        return fail(name, 'must be a valid time zone.');
    }
};

export const APP_NAME = required('APP_NAME');
export const APP_PORT = integer('APP_PORT', 1);
export const APP_KEY = required('APP_KEY');
export const APP_DEBUG = flag('APP_DEBUG');
// Set by the Fly deploy; empty when running locally.
export const APP_VERSION = text('APP_VERSION');
export const APP_ENV = text('APP_ENV');
export const APP_HTTPS = flag('APP_HTTPS');

export const TIMEZONE = timeZone('TIMEZONE');
export const RATE_LIMIT_MAX = integer('RATE_LIMIT_MAX', 1);
export const ATTENDANCE_MIN = integer('ATTENDANCE_MIN', 1);
export const PAGINATION_MAX = integer('PAGINATION_MAX', 1);
export const LEADERBOARD_RANKS_MAX = integer('LEADERBOARD_RANKS_MAX', 1);
export const LEADERBOARD_DAYS_MAX = integer('LEADERBOARD_DAYS_MAX', 1);
export const REPEATING_MAX = integer('REPEATING_MAX', 1);
export const DEVICE_MAX = integer('DEVICE_MAX', 1);
export const CLOUD_STORAGE_MAX = integer('CLOUD_STORAGE_MAX', 1);
export const ORPHAN_DELETE_TTL = integer('ORPHAN_DELETE_TTL', 1);

export const JWT_ACCESS_TTL = required('JWT_ACCESS_TTL');
export const JWT_REFRESH_TTL = required('JWT_REFRESH_TTL');

export const DB_HOST = required('DB_HOST');
export const DB_PORT = integer('DB_PORT', 1);
export const DB_DIRECT_HOST = required('DB_DIRECT_HOST');
export const DB_DIRECT_PORT = integer('DB_DIRECT_PORT', 1);
export const DB_USER = required('DB_USER');
export const DB_NAME = required('DB_NAME');
export const DB_SSL = flag('DB_SSL');

export const REDIS_HOST = required('REDIS_HOST');
export const REDIS_PORT = integer('REDIS_PORT', 1);
export const REDIS_DB = integer('REDIS_DB', 0);
export const REDIS_TLS = flag('REDIS_TLS');
export const REDIS_TTL = integer('REDIS_TTL', 1);

export const UPSTASH_BLOB_TOKEN = text('UPSTASH_BLOB_TOKEN');
export const MAYTAPI_PRODUCT_ID = text('MAYTAPI_PRODUCT_ID');
export const MAYTAPI_PHONE_ID = text('MAYTAPI_PHONE_ID');
export const MAYTAPI_API_KEY = text('MAYTAPI_API_KEY');
export const GMAIL_EMAIL_ID = text('GMAIL_EMAIL_ID');
export const GMAIL_APP_KEY = text('GMAIL_APP_KEY');

export const orgName = (): string => text('ORG_NAME');
export const clientDomain = (): string => text('CLIENT_DOMAIN');
export const clientPort = (): string => text('CLIENT_PORT');
export const clientHttps = (): boolean => flag('CLIENT_HTTPS');
export const jwtAccessSecret = (): string => required('JWT_ACCESS_SECRET');
export const jwtRefreshSecret = (): string => required('JWT_REFRESH_SECRET');

clientHttps();
jwtAccessSecret();
jwtRefreshSecret();
