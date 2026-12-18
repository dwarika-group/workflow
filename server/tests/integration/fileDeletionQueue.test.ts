import { BlobError } from '@upstash/blob';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { redis } from 'config/cache.config';
import { processFileDeletions } from 'job/fileDeletion.job';
import {
    DELETION_FAILURES,
    DELETION_JOBS,
    DELETION_QUEUE,
    UPLOAD_HOLD_MS,
    claimUploadedFiles,
    completeFileDeletion,
    enqueueFileDeletions,
    holdUploadedFiles,
    leaseFileDeletions,
} from 'util/fileDeletionQueue.util';
import { drainFileDeletions } from '../drainFileDeletions';

const del = vi.hoisted(() => vi.fn<(key: string) => Promise<void>>().mockResolvedValue(undefined));
vi.mock('config/storage.config', () => ({ blob: { del } }));

vi.mock('config/cache.config', async (importOriginal) => {
    const config = await importOriginal<typeof import('config/cache.config')>();
    return { ...config, redis: config.redis.duplicate({ keyPrefix: 'test:file-deletion:' }) };
});

const at = async <T>(now: number, run: () => Promise<T>): Promise<T> => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
        return await run();
    } finally {
        clock.mockRestore();
    }
};

beforeEach(async () => {
    await redis.del(DELETION_QUEUE, DELETION_JOBS, DELETION_FAILURES);
    del.mockClear();
});

afterAll(async () => {
    await redis.del(DELETION_QUEUE, DELETION_JOBS, DELETION_FAILURES);
    redis.disconnect();
});

describe('file deletion queue', () => {
    it('leases jobs and ignores acknowledgments from expired workers', async () => {
        const key = 'test/deletion-lease';
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        expect(del).not.toHaveBeenCalledWith(key);

        const [leased] = await leaseFileDeletions();
        expect(leased).toMatchObject({ key, expires_at: null });
        expect(await leaseFileDeletions()).toEqual([]);

        const [released] = await leaseFileDeletions(leased!.leaseUntil);
        expect(released?.key).toBe(key);
        await completeFileDeletion(leased!);
        const [last] = await leaseFileDeletions(released!.leaseUntil);
        expect(last?.key).toBe(key);
        await completeFileDeletion(last!);
        expect(await leaseFileDeletions(last!.leaseUntil)).toEqual([]);
        expect(await redis.hlen(DELETION_JOBS)).toBe(0);
    });

    it('retries a storage failure and acknowledges a file that is already gone', async () => {
        del.mockRejectedValueOnce(new Error('Temporary storage failure'));
        del.mockRejectedValueOnce(new BlobError('not_found'));
        const key = 'test/deletion-retry';
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        expect(await processFileDeletions()).toBe(1);
        expect(await processFileDeletions()).toBe(0);

        await at(Date.now() + 60_001, async () => {
            expect(await processFileDeletions()).toBe(1);
            expect(await processFileDeletions()).toBe(0);
        });
        expect(del.mock.calls).toEqual([[key], [key]]);
        expect(await redis.hlen(DELETION_FAILURES)).toBe(0);
    });

    it('runs a deletion again when it is queued while a worker holds it', async () => {
        const key = 'test/deletion-requeued';
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        const [leased] = await leaseFileDeletions();
        await enqueueFileDeletions([{ key, path: '/unused' }]);
        await completeFileDeletion(leased!);

        await drainFileDeletions();
        expect(del.mock.calls).toEqual([[key]]);
    });
});

describe('uploaded files held for a submission', () => {
    const upload = (key: string) => ({ key, path: '/unused' });

    it('deletes an upload nobody claims once it expires', async () => {
        const now = Date.now();
        const key = 'test/upload-unclaimed';
        await holdUploadedFiles([upload(key)], now);
        expect(JSON.parse((await redis.hget(DELETION_JOBS, key))!)).toMatchObject({ expires_at: now + UPLOAD_HOLD_MS });

        await at(now + UPLOAD_HOLD_MS - 1, drainFileDeletions);
        expect(del).not.toHaveBeenCalled();
        await at(now + UPLOAD_HOLD_MS, drainFileDeletions);
        expect(del.mock.calls).toEqual([[key]]);
    });

    it('keeps an upload claimed in time and refuses a second claim', async () => {
        const now = Date.now();
        const keys = ['test/upload-claimed-1', 'test/upload-claimed-2'];
        await holdUploadedFiles(keys.map(upload), now);

        expect(await claimUploadedFiles(keys, now + UPLOAD_HOLD_MS - 1)).toBe(true);
        expect(await claimUploadedFiles([keys[0]!], now + 1)).toBe(false);
        await at(now + UPLOAD_HOLD_MS * 2, drainFileDeletions);
        expect(del).not.toHaveBeenCalled();
        expect(await redis.zcard(DELETION_QUEUE)).toBe(0);
        expect(await redis.hlen(DELETION_JOBS)).toBe(0);
    });

    it('claims nothing when one of the files expired, was never uploaded or is set for deletion', async () => {
        const now = Date.now();
        const held = 'test/upload-held';
        const expired = 'test/upload-expired';
        const removed = 'test/upload-removed';
        await holdUploadedFiles([upload(held), upload(removed)], now);
        await holdUploadedFiles([upload(expired)], now - UPLOAD_HOLD_MS);
        await enqueueFileDeletions([upload(removed)]);

        expect(await claimUploadedFiles([held, expired], now)).toBe(false);
        expect(await claimUploadedFiles([held, 'test/upload-unknown'], now)).toBe(false);
        expect(await claimUploadedFiles([held, removed], now)).toBe(false);
        expect(await claimUploadedFiles([held], now)).toBe(true);

        await at(Date.now() + 1_000, drainFileDeletions);
        expect(del.mock.calls.flat().sort()).toEqual([expired, removed]);
    });

    it('does not let a new hold delay a deletion that is already due', async () => {
        const key = 'test/upload-after-delete';
        await enqueueFileDeletions([upload(key)]);
        await holdUploadedFiles([upload(key)]);

        await drainFileDeletions();
        expect(del.mock.calls).toEqual([[key]]);
    });

    it('holds a claimed upload again for a fresh hour', async () => {
        const now = Date.now();
        const key = 'test/upload-restored';
        await holdUploadedFiles([upload(key)], now);
        expect(await claimUploadedFiles([key], now + 10)).toBe(true);
        await holdUploadedFiles([upload(key)], now + 10);

        await at(now + UPLOAD_HOLD_MS + 5, drainFileDeletions);
        expect(del).not.toHaveBeenCalled();
        expect(await claimUploadedFiles([key], now + UPLOAD_HOLD_MS + 5)).toBe(true);
    });
});
