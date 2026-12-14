import { BlobError } from '@upstash/blob';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { processFileDeletions } from 'job/fileDeletion.job';
import { claimFileDeletions, completeFileDeletion, enqueueFileDeletions } from 'util/fileDeletionQueue.util';
import { drainFileDeletions } from '../drainFileDeletions';

const del = vi.hoisted(() => vi.fn<(key: string) => Promise<void>>().mockResolvedValue(undefined));
vi.mock('config/storage.config', () => ({ blob: { del } }));

vi.mock('config/cache.config', async (importOriginal) => {
    const config = await importOriginal<typeof import('config/cache.config')>();
    return { ...config, redis: config.redis.duplicate({ keyPrefix: 'test:file-deletion:' }) };
});

afterAll(async () => {
    await redis.del('storage:deletions:queue', 'storage:deletions:failures');
    redis.disconnect();
});

describe('file deletion queue', () => {
    it('leases jobs and ignores acknowledgments from expired workers', async () => {
        await drainFileDeletions();
        const key = 'test/deletion-lease';
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        expect(del).not.toHaveBeenCalledWith(key);

        const [claimed] = await claimFileDeletions();
        expect(claimed?.key).toBe(key);
        expect(await claimFileDeletions()).toEqual([]);

        const [reclaimed] = await claimFileDeletions(claimed!.leaseUntil);
        expect(reclaimed?.member).toBe(claimed!.member);
        await completeFileDeletion(claimed!);
        const [last] = await claimFileDeletions(reclaimed!.leaseUntil);
        expect(last?.member).toBe(claimed!.member);
        await completeFileDeletion(last!);
        expect(await claimFileDeletions(last!.leaseUntil)).toEqual([]);
    });

    it('retries a storage failure and acknowledges a file that is already gone', async () => {
        await drainFileDeletions();
        del.mockClear();
        del.mockRejectedValueOnce(new Error('Temporary storage failure'));
        del.mockRejectedValueOnce(new BlobError('not_found'));
        const key = 'test/deletion-retry';
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        expect(await processFileDeletions()).toBe(1);
        expect(await processFileDeletions()).toBe(0);

        const nextAttempt = Date.now() + 60_001;
        const clock = vi.spyOn(Date, 'now').mockReturnValue(nextAttempt);
        try {
            expect(await processFileDeletions()).toBe(1);
            expect(await processFileDeletions()).toBe(0);
        } finally {
            clock.mockRestore();
        }
        expect(del.mock.calls).toEqual([[key], [key]]);
    });
});
