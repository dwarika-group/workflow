import { APP_ENV, APP_VERSION } from 'config/env.config';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { blob } from 'config/storage.config';
import { jobsHealthy } from 'job/manager.job';

type Status = 'OK' | 'DOWN';

const CHECK_TIMEOUT_MS = 1000;

/** Runs one dependency check, treating a throw or a reply slower than a second as down. */
const check = async (probe: () => Promise<unknown>): Promise<Status> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Health check timed out.')), CHECK_TIMEOUT_MS);
    });
    try {
        await Promise.race([probe(), timeout]);
        return 'OK';
    } catch {
        return 'DOWN';
    } finally {
        clearTimeout(timer);
    }
};

export const fetchHealth = async () => {
    const [database, cache, storage] = await Promise.all([
        check(() => prisma.$queryRaw`SELECT 1`),
        check(() => redis.ping()),
        // Without a blob token the server stores files on its own disk, which needs no check.
        blob ? check(() => blob!.list({ limit: 1 })) : Promise.resolve<Status>('OK'),
    ]);
    const health = {
        version: APP_VERSION || 'local',
        environment: APP_ENV || 'local',
        uptime: Math.floor(process.uptime()),
        memory: Math.round(process.memoryUsage().rss / 1024 / 1024),
        database,
        cache,
        storage,
        jobs: (jobsHealthy() ? 'OK' : 'DOWN') as Status,
    };
    // Only the database and the cache stop the API from working, so only they fail the check.
    return { healthy: database === 'OK' && cache === 'OK', health };
};
