import path from 'path';
import dotenv from 'dotenv';
import Redis from 'ioredis';
import { Client } from 'pg';

export const DELETION_QUEUE = 'storage:deletions:queue';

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

const REPLACE = `
if redis.call('ZREM', KEYS[1], ARGV[1]) == 0 then return 0 end
if ARGV[3] ~= '' then redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3]) end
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
    try {
        const job: unknown = JSON.parse(member);
        return typeof job === 'object' && job !== null ? (job as Record<string, unknown>) : null;
    } catch {
        return null;
    }
};

const isOldJob = (job: Record<string, unknown>) =>
    typeof job.formFilename === 'string' && !job.blueprintId && !job.prefix;

export const convertFileDeletions = async (
    queue: QueueStore,
    isReferenced: ReferenceCheck,
): Promise<ConversionSummary> => {
    const entries = await queue.zrange(DELETION_QUEUE, 0, -1, 'WITHSCORES');
    const summary: ConversionSummary = { jobs: 0, dropped: 0, rewritten: 0 };
    for (let i = 0; i < entries.length; i += 2) {
        const member = entries[i]!;
        const job = parse(member);
        if (!job || !isOldJob(job)) continue;
        summary.jobs++;
        const projectId = typeof job.projectId === 'string' ? job.projectId : null;
        const referenced = await isReferenced(job.formFilename as string, projectId);
        const plain = { ...job };
        delete plain.formFilename;
        const replaced = await queue.eval(
            REPLACE,
            1,
            DELETION_QUEUE,
            member,
            entries[i + 1]!,
            referenced ? '' : JSON.stringify(plain),
        );
        if (replaced !== 1) continue;
        if (referenced) summary.dropped++;
        else summary.rewritten++;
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
