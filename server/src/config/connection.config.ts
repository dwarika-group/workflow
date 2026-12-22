import type { RedisOptions } from 'ioredis';

const env = (name: string): string => process.env[name]?.trim() ?? '';

export const databaseUrl = (target: 'pooled' | 'direct'): string => {
    const host = env(target === 'direct' ? 'DB_DIRECT_HOST' : 'DB_HOST');
    const port = env(target === 'direct' ? 'DB_DIRECT_PORT' : 'DB_PORT');
    const password = encodeURIComponent(env('DB_PASSWORD'));
    const ssl = env('DB_SSL') === 'true' ? '?sslmode=require' : '';
    return `postgresql://${env('DB_USER')}:${password}@${host}:${port}/${env('DB_NAME')}${ssl}`;
};

export const redisOptions = (): RedisOptions => ({
    host: env('REDIS_HOST'),
    port: Number(env('REDIS_PORT')),
    password: env('REDIS_PASSWORD') || undefined,
    db: Number(env('REDIS_DB')),
    ...(env('REDIS_TLS') === 'true' ? { tls: {} } : {}),
});
