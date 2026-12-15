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

const findReferencedFormFiles = async (jobs: FileDeletionJob[]): Promise<Set<string>> => {
    const checks = [...new Map(jobs.filter((job) => job.formFilename).map((job) => [job.key, job])).values()];
    if (checks.length === 0) return new Set();
    const rows = await prisma.$queryRaw<{ key: string }[]>`
        SELECT f.key
        FROM unnest(
            ${checks.map(({ key }) => key)}::text[],
            ${checks.map(({ formFilename }) => formFilename!)}::text[],
            ${checks.map(({ projectId }) => projectId ?? null)}::text[]
        ) AS f(key, name, project_id)
        WHERE EXISTS (
            SELECT 1 FROM "ChainlistRow" r
            WHERE (f.project_id IS NULL OR r.project_id = f.project_id) AND strpos(r.form_data::text, f.name) > 0
        ) OR EXISTS (
            SELECT 1 FROM "ChainlistRowTaskLink" l
            JOIN "ChainlistRowTask" t ON t.id = l.row_task_id
            WHERE (f.project_id IS NULL OR t.project_id = f.project_id) AND strpos(l.form_data::text, f.name) > 0
        )`;
    return new Set(rows.map(({ key }) => key));
};

const retry = async (job: FileDeletionJob, error: unknown) => {
    const attempt = await retryFileDeletion(job);
    if (attempt > 0) logger.warn(`[FileDeletion] Attempt ${attempt} failed for ${job.key}: ${String(error)}`);
};

export const processFileDeletions = async (): Promise<number> => {
    const jobs = await claimFileDeletions();
    if (jobs.length === 0) return 0;

    const references = await findReferencedFormFiles(jobs).catch((error: unknown) => ({ error }));
    await Promise.all(
        jobs.map(async (job) => {
            try {
                if (job.formFilename && 'error' in references) throw references.error;
                const stillUsed = job.formFilename && references instanceof Set && references.has(job.key);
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
