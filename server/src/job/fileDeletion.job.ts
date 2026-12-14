import { unlink } from 'node:fs/promises';
import { BlobError } from '@upstash/blob';
import { prisma } from 'config/database.config';
import { blob } from 'config/storage.config';
import {
    claimFileDeletions,
    completeFileDeletion,
    onFileDeletionQueued,
    retryFileDeletion,
    type FileDeletionJob,
} from 'util/fileDeletionQueue.util';
import logger from 'util/logger.util';
import { scheduleByDeadline } from './manager.job';

const POLL_INTERVAL_MS = 5_000;
const DELETE_TIMEOUT_MS = 30_000;

const deleteFile = async (job: FileDeletionJob): Promise<void> => {
    if (job.backend === 'blob') {
        if (!blob) throw new Error('Blob storage is unavailable.');
        try {
            await blob.del(job.key);
        } catch (error) {
            if (!(error instanceof BlobError && error.code === 'not_found')) throw error;
        }
        return;
    }

    try {
        await unlink(job.path);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
};

const deleteWithDeadline = async (job: FileDeletionJob) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        await Promise.race([
            deleteFile(job),
            new Promise<never>((_, reject) => {
                timer = setTimeout(() => reject(new Error('Storage deletion timed out.')), DELETE_TIMEOUT_MS);
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
};

const findReferencedFormFiles = async (filenames: string[]): Promise<Set<string>> => {
    if (filenames.length === 0) return new Set();
    const rows = await prisma.$queryRaw<{ name: string }[]>`
        SELECT name FROM unnest(${filenames}::text[]) AS name
        WHERE EXISTS (SELECT 1 FROM "ChainlistRow" r WHERE strpos(r.form_data::text, name) > 0)
           OR EXISTS (SELECT 1 FROM "ChainlistRowTaskLink" l WHERE strpos(l.form_data::text, name) > 0)`;
    return new Set(rows.map(({ name }) => name));
};

const retry = async (job: FileDeletionJob, error: unknown) => {
    const attempt = await retryFileDeletion(job);
    if (attempt > 0) logger.warn(`[FileDeletion] Attempt ${attempt} failed for ${job.key}: ${String(error)}`);
};

export const processFileDeletions = async (): Promise<number> => {
    const jobs = await claimFileDeletions();
    if (jobs.length === 0) return 0;

    const names = [...new Set(jobs.flatMap(({ formFilename }) => formFilename ?? []))];
    const references = await findReferencedFormFiles(names).catch((error: unknown) => ({ error }));
    await Promise.all(
        jobs.map(async (job) => {
            try {
                if (job.formFilename && 'error' in references) throw references.error;
                const stillUsed = job.formFilename && references instanceof Set && references.has(job.formFilename);
                if (!stillUsed) await deleteWithDeadline(job);
            } catch (error) {
                await retry(job, error);
                return;
            }
            await completeFileDeletion(job);
        }),
    );
    return jobs.length;
};

export const start = (): void => {
    const wake = scheduleByDeadline(
        async () => {
            const processed = await processFileDeletions();
            return Date.now() + (processed > 0 ? 0 : POLL_INTERVAL_MS);
        },
        (error) => logger.error(`[FileDeletion] Queue worker failed: ${String(error)}`),
    );
    onFileDeletionQueued(wake);
    wake();
};
