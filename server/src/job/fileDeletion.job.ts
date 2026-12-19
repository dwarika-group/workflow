import { rm, unlink } from 'node:fs/promises';
import { BlobError } from '@upstash/blob';
import { prisma } from 'config/database.config';
import { blob } from 'config/storage.config';
import {
    leaseFileDeletions,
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
            await blob.del(job.prefix ? { prefix: job.key } : job.key);
        } catch (error) {
            if (!(error instanceof BlobError && error.code === 'not_found')) throw error;
        }
        return;
    }

    if (job.prefix) {
        await rm(job.path, { recursive: true, force: true });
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

const needsChainlistCheck = (job: FileDeletionJob): boolean => !job.prefix && !!job.filename && !!job.blueprintId;

const needsEmployeeCheck = (job: FileDeletionJob): boolean => !job.prefix && !!job.filename && !!job.employeeId;

const needsReferenceCheck = (job: FileDeletionJob): boolean => needsChainlistCheck(job) || needsEmployeeCheck(job);

const uniqueByKey = (jobs: FileDeletionJob[]): FileDeletionJob[] => [
    ...new Map(jobs.map((job) => [job.key, job])).values(),
];

const findScopedReferences = async (jobs: FileDeletionJob[]): Promise<string[]> => {
    const checks = uniqueByKey(jobs.filter(needsChainlistCheck));
    if (checks.length === 0) return [];
    const rows = await prisma.$queryRaw<{ key: string }[]>`
        SELECT f.key
        FROM unnest(
            ${checks.map(({ key }) => key)}::text[],
            ${checks.map(({ filename }) => filename!)}::text[],
            ${checks.map(({ projectId }) => projectId ?? null)}::text[],
            ${checks.map(({ blueprintId }) => blueprintId!)}::text[],
            ${checks.map(({ stepId }) => stepId ?? null)}::text[]
        ) AS f(key, name, project_id, blueprint_id, step_id)
        WHERE (
            f.step_id IS NULL AND EXISTS (
                SELECT 1 FROM "ChainlistRow" r
                JOIN "ChainlistFormRecord" fr ON fr.row_id = r.id
                WHERE r.project_id = f.project_id AND r.blueprint_id = f.blueprint_id
                    AND fr.data = f.name AND fr.type IN ('PHOTO', 'DOCUMENT')
            )
        ) OR (
            f.step_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM "ChainlistRowTask" t
                LEFT JOIN "ChainlistRowTaskLink" l ON l.row_task_id = t.id
                WHERE t.project_id = f.project_id AND t.blueprint_id = f.blueprint_id AND t.step_id = f.step_id
                    AND (
                        EXISTS (
                            SELECT 1 FROM "ChainlistRowTaskAttachment" a
                            WHERE a.task_id = t.id AND a.data = f.name AND a.type <> 'LOCATION'
                        )
                        OR EXISTS (
                            SELECT 1 FROM "ChainlistFormRecord" fr
                            WHERE fr.link_id = l.id AND fr.data = f.name AND fr.type IN ('PHOTO', 'DOCUMENT')
                        )
                    )
            )
        )`;
    return rows.map(({ key }) => key);
};

const findEmployeeReferences = async (jobs: FileDeletionJob[]): Promise<string[]> => {
    const checks = uniqueByKey(jobs.filter(needsEmployeeCheck));
    if (checks.length === 0) return [];
    const rows = await prisma.$queryRaw<{ key: string }[]>`
        SELECT f.key
        FROM unnest(
            ${checks.map(({ key }) => key)}::text[],
            ${checks.map(({ employeeId }) => employeeId!)}::text[],
            ${checks.map(({ filename }) => filename!)}::text[]
        ) AS f(key, employee_id, name)
        WHERE EXISTS (
            SELECT 1 FROM "EmployeeRecord" r
            WHERE r.employee_id = f.employee_id AND r.data = f.name AND r.type IN ('PHOTO', 'DOCUMENT')
        )`;
    return rows.map(({ key }) => key);
};

const findReferencedFiles = async (jobs: FileDeletionJob[]): Promise<Set<string>> => {
    const [chainlists, employees] = await Promise.all([findScopedReferences(jobs), findEmployeeReferences(jobs)]);
    return new Set([...chainlists, ...employees]);
};

const retry = async (job: FileDeletionJob, error: unknown) => {
    const attempt = await retryFileDeletion(job);
    if (attempt > 0) logger.warn(`[FileDeletion] Attempt ${attempt} failed for ${job.key}: ${String(error)}`);
};

export const processFileDeletions = async (): Promise<number> => {
    const jobs = await leaseFileDeletions();
    if (jobs.length === 0) return 0;

    const references = await findReferencedFiles(jobs).catch((error: unknown) => ({ error }));
    await Promise.all(
        jobs.map(async (job) => {
            try {
                const checked = needsReferenceCheck(job);
                if (checked && 'error' in references) throw references.error;
                const stillUsed = checked && references instanceof Set && references.has(job.key);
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
