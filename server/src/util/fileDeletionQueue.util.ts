import { randomUUID } from 'node:crypto';
import { redis } from 'config/cache.config';
import { blob } from 'config/storage.config';

const QUEUE = 'storage:deletions:queue';
const FAILURES = 'storage:deletions:failures';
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
    prefix?: boolean;
}

export interface FileDeletionJob extends FileDeletion {
    backend: 'blob' | 'local';
    member: string;
    leaseUntil: number;
}

const listeners = new Set<() => void>();

export const onFileDeletionQueued = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export const enqueueFileDeletions = async (files: readonly FileDeletion[]): Promise<void> => {
    const unique = [...new Map(files.map((file) => [file.key, file])).values()];
    const now = Date.now();
    const backend = blob ? 'blob' : 'local';
    for (let offset = 0; offset < unique.length; offset += ENQUEUE_BATCH_SIZE) {
        const batch = unique.slice(offset, offset + ENQUEUE_BATCH_SIZE);
        // Two removal events for a shared file can arrive while its first job is leased.
        await redis.zadd(
            QUEUE,
            ...batch.flatMap(({ key, path, filename, projectId, blueprintId, stepId, prefix }) => [
                now,
                JSON.stringify({
                    id: randomUUID(),
                    backend,
                    key,
                    path,
                    filename,
                    projectId,
                    blueprintId,
                    stepId,
                    prefix,
                }),
            ]),
        );
        listeners.forEach((listener) => listener());
    }
};

const CLAIM = `
local jobs = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0, ARGV[3])
for _, job in ipairs(jobs) do
    redis.call('ZADD', KEYS[1], ARGV[2], job)
end
return jobs
`;

export const claimFileDeletions = async (now = Date.now()): Promise<FileDeletionJob[]> => {
    const leaseUntil = now + LEASE_MS;
    const members = (await redis.eval(CLAIM, 1, QUEUE, now, leaseUntil, BATCH_SIZE)) as string[];
    return members.map((member) => ({
        ...(JSON.parse(member) as Omit<FileDeletionJob, 'member' | 'leaseUntil'>),
        member,
        leaseUntil,
    }));
};

const SETTLE = `
local score = redis.call('ZSCORE', KEYS[1], ARGV[1])
if not score or tonumber(score) ~= tonumber(ARGV[2]) then return 0 end
if ARGV[3] == 'done' then
    redis.call('ZREM', KEYS[1], ARGV[1])
    redis.call('HDEL', KEYS[2], ARGV[1])
    return 0
end

local failures = redis.call('HINCRBY', KEYS[2], ARGV[1], 1)
local delay = math.min(60000 * 2 ^ math.min(failures - 1, 6), 3600000)
redis.call('ZADD', KEYS[1], tonumber(ARGV[4]) + delay, ARGV[1])
return failures
`;

export const completeFileDeletion = (job: FileDeletionJob) =>
    redis.eval(SETTLE, 2, QUEUE, FAILURES, job.member, job.leaseUntil, 'done', Date.now());

export const retryFileDeletion = (job: FileDeletionJob, now = Date.now()) =>
    redis.eval(SETTLE, 2, QUEUE, FAILURES, job.member, job.leaseUntil, 'retry', now) as Promise<number>;
