import path from 'path';
import dotenv from 'dotenv';
import Redis from 'ioredis';
import { Client } from 'pg';

export const DELETION_QUEUE = 'storage:deletions:queue';
export const DELETION_JOBS = 'storage:deletions:jobs';
export const DELETION_FAILURES = 'storage:deletions:failures';

export interface ConversionSummary {
    jobs: number;
    dropped: number;
    rewritten: number;
}

export type ReferenceCheck = (filename: string, projectId: string | null) => Promise<boolean>;

interface QueueStore {
    zrange(key: string, start: number, stop: number, withScores: 'WITHSCORES'): Promise<string[]>;
    eval(script: string, keys: number, ...args: (string | number)[]): Promise<unknown>;
}

const DROP = `
if redis.call('ZREM', KEYS[1], ARGV[1]) == 0 then return 0 end
redis.call('HDEL', KEYS[3], ARGV[1])
return 1
`;

const REWRITE = `
if redis.call('ZREM', KEYS[1], ARGV[1]) == 0 then return 0 end
local failures = redis.call('HGET', KEYS[3], ARGV[1])
redis.call('HDEL', KEYS[3], ARGV[1])
local current = redis.call('ZSCORE', KEYS[1], ARGV[3])
if not current or tonumber(ARGV[2]) < tonumber(current) then
    redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
end
redis.call('HSET', KEYS[2], ARGV[3], ARGV[4])
if failures then
    local known = redis.call('HGET', KEYS[3], ARGV[3])
    if not known or tonumber(failures) > tonumber(known) then redis.call('HSET', KEYS[3], ARGV[3], failures) end
end
return 1
`;

export const REFERENCE_SQL = `
    SELECT 1 FROM "ChainlistFormRecord" fr
    LEFT JOIN "ChainlistRow" r ON r.id = fr.row_id
    LEFT JOIN "ChainlistRowTaskLink" l ON l.id = fr.link_id
    LEFT JOIN "ChainlistRowTask" t ON t.id = l.row_task_id
    WHERE fr.data = $1 AND fr.type IN ('PHOTO', 'DOCUMENT')
        AND ($2::text IS NULL OR COALESCE(r.project_id, t.project_id) = $2)
    LIMIT 1
`;

const parse = (member: string): Record<string, unknown> | null => {
    if (!member.startsWith('{')) return null;
    try {
        const job: unknown = JSON.parse(member);
        return typeof job === 'object' && job !== null && typeof (job as { key?: unknown }).key === 'string'
            ? (job as Record<string, unknown>)
            : null;
    } catch {
        return null;
    }
};

const isFormFilenameJob = (job: Record<string, unknown>) =>
    typeof job.formFilename === 'string' && !job.blueprintId && !job.prefix;

const storedJob = ({ backend, key, path, filename, projectId, blueprintId, stepId, prefix }: Record<string, unknown>) =>
    JSON.stringify({ backend, key, path, filename, projectId, blueprintId, stepId, prefix, expires_at: null });

export const convertFileDeletions = async (
    queue: QueueStore,
    isReferenced: ReferenceCheck,
): Promise<ConversionSummary> => {
    const entries = await queue.zrange(DELETION_QUEUE, 0, -1, 'WITHSCORES');
    const summary: ConversionSummary = { jobs: 0, dropped: 0, rewritten: 0 };
    for (let i = 0; i < entries.length; i += 2) {
        const member = entries[i]!;
        const job = parse(member);
        if (!job) continue;
        summary.jobs++;
        if (isFormFilenameJob(job)) {
            const projectId = typeof job.projectId === 'string' ? job.projectId : null;
            if (await isReferenced(job.formFilename as string, projectId)) {
                if ((await queue.eval(DROP, 3, DELETION_QUEUE, DELETION_JOBS, DELETION_FAILURES, member)) === 1) {
                    summary.dropped++;
                }
                continue;
            }
        }
        const rewritten = await queue.eval(
            REWRITE,
            3,
            DELETION_QUEUE,
            DELETION_JOBS,
            DELETION_FAILURES,
            member,
            entries[i + 1]!,
            job.key as string,
            storedJob(job),
        );
        if (rewritten === 1) summary.rewritten++;
    }
    return summary;
};

const databaseUrl = (): string => {
    const host = process.env.DB_DIRECT_HOST || process.env.DB_HOST;
    const port = process.env.DB_DIRECT_PORT || process.env.DB_PORT;
    return (
        `postgresql://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD ?? '')}` +
        `@${host}:${port}/${process.env.DB_NAME}${process.env.DB_SSL === 'true' ? '?sslmode=require' : ''}`
    );
};

const run = async (): Promise<void> => {
    if (process.env.NODE_ENV !== 'production') {
        dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });
    }
    const redis = new Redis({
        host: process.env.REDIS_HOST,
        port: parseInt(process.env.REDIS_PORT as string, 10),
        password: process.env.REDIS_PASSWORD || undefined,
        db: parseInt(process.env.REDIS_DB as string, 10),
        ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
        maxRetriesPerRequest: 3,
    });
    const client = new Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 15_000 });
    await client.connect();
    try {
        const summary = await convertFileDeletions(
            redis,
            async (filename, projectId) => (await client.query(REFERENCE_SQL, [filename, projectId])).rowCount! > 0,
        );
        console.info(
            `File deletion queue: ${summary.jobs} old jobs, ${summary.rewritten} rewritten, ` +
                `${summary.dropped} dropped because the file is still used`,
        );
    } finally {
        await client.end();
        redis.disconnect();
    }
};

if (typeof require !== 'undefined' && require.main === module) {
    run().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
}
