import { redis } from 'config/cache.config';
import { blob } from 'config/storage.config';
import { ORPHAN_DELETE_TTL } from 'config/env.config';

export const DELETION_QUEUE = 'v1:storage:deletions:queue';
export const DELETION_JOBS = 'v1:storage:deletions:jobs';
export const DELETION_FAILURES = 'v1:storage:deletions:failures';
export const UPLOAD_HOLD_MS = ORPHAN_DELETE_TTL * 1000;
const BATCH_SIZE = 16;
const ENQUEUE_BATCH_SIZE = 200;
const LEASE_MS = 120_000;

export interface FileDeletion {
    key: string;
    path: string;
    filename?: string;
    projectId?: string;
    blueprintId?: string;
    stepId?: string | null;
    employeeId?: string;
    prefix?: boolean;
}

export interface StoredFileDeletion extends FileDeletion {
    backend: 'blob' | 'local';
    expires_at: number | null;
}

export interface FileDeletionJob extends StoredFileDeletion {
    leaseUntil: number;
}

const listeners = new Set<() => void>();

export const onFileDeletionQueued = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

const ENQUEUE = `
for i = 2, #ARGV, 3 do
    local key, job, expires = ARGV[i], ARGV[i + 1], ARGV[i + 2]
    if expires == '' then
        redis.call('HSET', KEYS[2], key, job)
        redis.call('ZADD', KEYS[1], ARGV[1], key)
    elseif redis.call('HSETNX', KEYS[2], key, job) == 1 then
        redis.call('ZADD', KEYS[1], expires, key)
    end
end
return 0
`;

export const enqueueFileDeletions = async (
    files: readonly FileDeletion[],
    expiresAt: number | null = null,
): Promise<void> => {
    const unique = [...new Map(files.map((file) => [file.key, file])).values()];
    const backend = blob ? 'blob' : 'local';
    for (let offset = 0; offset < unique.length; offset += ENQUEUE_BATCH_SIZE) {
        const batch = unique.slice(offset, offset + ENQUEUE_BATCH_SIZE);
        await redis.eval(
            ENQUEUE,
            2,
            DELETION_QUEUE,
            DELETION_JOBS,
            Date.now(),
            ...batch.flatMap(({ key, path, filename, projectId, blueprintId, stepId, employeeId, prefix }) => {
                const job: StoredFileDeletion = {
                    backend,
                    key,
                    path,
                    filename,
                    projectId,
                    blueprintId,
                    stepId,
                    employeeId,
                    prefix,
                    expires_at: expiresAt,
                };
                return [key, JSON.stringify(job), expiresAt === null ? '' : expiresAt];
            }),
        );
        if (expiresAt === null) listeners.forEach((listener) => listener());
    }
};

export const holdUploadedFiles = (files: readonly FileDeletion[], now = Date.now()): Promise<void> =>
    enqueueFileDeletions(files, now + UPLOAD_HOLD_MS);

const CLAIM_UPLOADS = `
for i = 2, #ARGV do
    local job = redis.call('HGET', KEYS[2], ARGV[i])
    if not job then return 0 end
    local expires = cjson.decode(job).expires_at
    if type(expires) ~= 'number' or expires <= tonumber(ARGV[1]) then return 0 end
    local score = redis.call('ZSCORE', KEYS[1], ARGV[i])
    if not score or tonumber(score) ~= expires then return 0 end
end
for i = 2, #ARGV do
    redis.call('ZREM', KEYS[1], ARGV[i])
    redis.call('HDEL', KEYS[2], ARGV[i])
    redis.call('HDEL', KEYS[3], ARGV[i])
end
return 1
`;

export const claimUploadedFiles = async (keys: readonly string[], now = Date.now()): Promise<boolean> => {
    const unique = [...new Set(keys)];
    if (unique.length === 0) return true;
    const claimed = await redis.eval(
        CLAIM_UPLOADS,
        3,
        DELETION_QUEUE,
        DELETION_JOBS,
        DELETION_FAILURES,
        now,
        ...unique,
    );
    return claimed === 1;
};

const LEASE = `
local keys = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, ARGV[3])
local jobs = {}
for _, key in ipairs(keys) do
    local job = redis.call('HGET', KEYS[2], key)
    if job then
        redis.call('ZADD', KEYS[1], ARGV[2], key)
        table.insert(jobs, job)
    else
        redis.call('ZREM', KEYS[1], key)
    end
end
return jobs
`;

export const leaseFileDeletions = async (now = Date.now()): Promise<FileDeletionJob[]> => {
    const leaseUntil = now + LEASE_MS;
    const jobs = (await redis.eval(LEASE, 2, DELETION_QUEUE, DELETION_JOBS, now, leaseUntil, BATCH_SIZE)) as string[];
    return jobs.map((job) => ({ ...(JSON.parse(job) as StoredFileDeletion), leaseUntil }));
};

const SETTLE = `
local score = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not score or tonumber(score) ~= tonumber(ARGV[2]) then return 0 end
if ARGV[3] == 'done' then
    redis.call('ZREM', KEYS[1], ARGV[1])
    redis.call('HDEL', KEYS[2], ARGV[1])
    redis.call('HDEL', KEYS[3], ARGV[1])
    return 0
end

local failures = redis.call('HINCRBY', KEYS[3], ARGV[1], 1)
local delay = math.min(60000 * 2 ^ math.min(failures - 1, 6), 3600000)
redis.call('ZADD', KEYS[1], tonumber(ARGV[4]) + delay, ARGV[1])
return failures
`;

export const completeFileDeletion = (job: FileDeletionJob) =>
    redis.eval(
        SETTLE,
        3,
        DELETION_QUEUE,
        DELETION_JOBS,
        DELETION_FAILURES,
        job.key,
        job.leaseUntil,
        'done',
        Date.now(),
    );

export const retryFileDeletion = (job: FileDeletionJob, now = Date.now()) =>
    redis.eval(
        SETTLE,
        3,
        DELETION_QUEUE,
        DELETION_JOBS,
        DELETION_FAILURES,
        job.key,
        job.leaseUntil,
        'retry',
        now,
    ) as Promise<number>;
