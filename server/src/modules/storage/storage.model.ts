import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { CLOUD_STORAGE_MAX, TIMEZONE } from 'config/env.config';
import { anySearchTermSql, searchIndexedDateSql, searchPersonSql } from 'util/searchSql';
import { storageBytes } from 'util/storageLimits';
import { STORAGE_FILE_SELECT, STORAGE_QUOTA_SELECT, storageAccessSelect } from './storage.constants';
import type { StorageUpload } from './storage.storage';
import type { ListQuery } from './storage.validation';

type Client = Prisma.TransactionClient;

export type StorageFileRow = Prisma.StorageFileGetPayload<{ select: typeof STORAGE_FILE_SELECT }>;
export type StorageAccessRow = Prisma.StorageFileGetPayload<{ select: ReturnType<typeof storageAccessSelect> }>;
export type StorageQuotaRow = Prisma.EmployeeGetPayload<{ select: typeof STORAGE_QUOTA_SELECT }>;

export const findStorageFilesByIds = (ids: string[]): Promise<StorageFileRow[]> =>
    prisma.storageFile.findMany({ where: { id: { in: ids } }, select: STORAGE_FILE_SELECT });

export const findStorageFileAccess = (id: string, viewerId: string | null): Promise<StorageAccessRow | null> =>
    prisma.storageFile.findUnique({ where: { id }, select: storageAccessSelect(viewerId) });

export const findStorageQuota = (employeeId: string, client: Client = prisma): Promise<StorageQuotaRow | null> =>
    client.employee.findUnique({ where: { id: employeeId }, select: STORAGE_QUOTA_SELECT });

export const sumStorageUsage = async (employeeId: string, client: Client = prisma): Promise<number> =>
    (await client.storageFile.aggregate({ where: { employee_id: employeeId }, _sum: { size: true } }))._sum.size ?? 0;

export const findSuspendedOwnerIds = async (ownerIds: string[]): Promise<Set<string>> => {
    if (!ownerIds.length) return new Set();
    const rows = await prisma.employee.findMany({
        where: {
            id: { in: ownerIds },
            OR: [{ deleted_at: { not: null } }, { permissions: { none: { name: 'STORAGE' } } }],
        },
        select: { id: true },
    });
    return new Set(rows.map(({ id }) => id));
};

export const countActiveEmployees = (ids: string[]): Promise<number> =>
    prisma.employee.count({ where: { id: { in: ids }, deleted_at: null } });

const dateMatches = (column: Prisma.Sql, term: string, pattern: string) =>
    searchIndexedDateSql(column, term, pattern, TIMEZONE);

const matchesTerm = (tab: ListQuery['tab']) => (term: string, pattern: string) => {
    const people =
        tab === 'owned'
            ? Prisma.sql`file.id IN (
                SELECT share.file_id FROM "StorageFileShare" share
                JOIN "Employee" employee ON employee.id = share.employee_id
                WHERE ${searchPersonSql(Prisma.sql`employee`, pattern)}
            )`
            : Prisma.sql`file.employee_id IN (
                SELECT employee.id FROM "Employee" employee WHERE ${searchPersonSql(Prisma.sql`employee`, pattern)}
            )`;
    const hasShares = Prisma.sql`EXISTS (SELECT 1 FROM "StorageFileShare" share WHERE share.file_id = file.id)`;
    return Prisma.sql`(
        lower(file.name) LIKE ${pattern}
        OR lower(file.mime) LIKE ${pattern}
        OR ${dateMatches(Prisma.sql`file.created_at`, term, pattern)}
        OR ${people}
        ${tab === 'owned' && 'public'.includes(term) ? Prisma.sql`OR file.public` : Prisma.empty}
        ${tab === 'owned' && 'shared'.includes(term) ? Prisma.sql`OR (NOT file.public AND ${hasShares})` : Prisma.empty}
        ${tab === 'owned' && 'private'.includes(term) ? Prisma.sql`OR (NOT file.public AND NOT ${hasShares})` : Prisma.empty}
        ${tab === 'received' && 'received'.includes(term) ? Prisma.sql`OR TRUE` : Prisma.empty}
    )`;
};

export async function findOrderedStorageFileIds(
    tab: ListQuery['tab'],
    employeeId: string,
    order: ListQuery['order'],
    year: ListQuery['year'],
    terms?: readonly string[],
): Promise<string[]> {
    const direction = order === 'OLD' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const scope =
        tab === 'owned'
            ? Prisma.sql`file.employee_id = ${employeeId}`
            : Prisma.sql`EXISTS (SELECT 1 FROM "StorageFileShare" share WHERE share.file_id = file.id AND share.employee_id = ${employeeId})`;
    const range = year
        ? Prisma.sql`AND file.created_at >= ${new Date(`${year}-01-01T00:00:00.000Z`)} AND file.created_at < ${new Date(`${year + 1}-01-01T00:00:00.000Z`)}`
        : Prisma.empty;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT file.id FROM "StorageFile" file
        WHERE ${scope}
        ${range}
        ${terms?.length ? Prisma.sql`AND ${anySearchTermSql(terms, matchesTerm(tab))}` : Prisma.empty}
        ORDER BY file.created_at ${direction}, file.id ${direction}
    `;
    return rows.map(({ id }) => id);
}

export type StorageCreateWrite =
    { status: 'saved'; rows: StorageFileRow[] } | { status: 'full'; left: number } | { status: 'denied' };

export const createStorageFileRows = (
    employeeId: string,
    uploads: readonly StorageUpload[],
): Promise<StorageCreateWrite> =>
    prisma.$transaction(async (tx): Promise<StorageCreateWrite> => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('storage-file'), hashtext(${employeeId}))::text`;
        const quota = await findStorageQuota(employeeId, tx);
        if (!quota || quota.deleted_at || !quota.permissions.length) return { status: 'denied' };
        const limit = storageBytes(Math.min(quota.storage ?? 0, CLOUD_STORAGE_MAX));
        const used = await sumStorageUsage(employeeId, tx);
        const incoming = uploads.reduce((sum, { size }) => sum + size, 0);
        if (used + incoming > limit) return { status: 'full', left: Math.max(limit - used, 0) };
        const rows: StorageFileRow[] = [];
        for (const { data, name, mime, size } of uploads) {
            rows.push(
                await tx.storageFile.create({
                    data: { employee_id: employeeId, data, name, mime, size },
                    select: STORAGE_FILE_SELECT,
                }),
            );
        }
        return { status: 'saved', rows };
    });

export type StorageUpdateWrite =
    | { status: 'missing' }
    | { status: 'foreign'; shared: boolean }
    | { status: 'saved'; row: StorageFileRow; before: string[]; after: string[] };

export const updateStorageFileRow = (
    id: string,
    employeeId: string,
    { name, public: isPublic, shared_ids }: { name?: string; public?: boolean; shared_ids?: string[] },
): Promise<StorageUpdateWrite> =>
    prisma.$transaction(async (tx): Promise<StorageUpdateWrite> => {
        const [locked] = await tx.$queryRaw<
            { employee_id: string }[]
        >`SELECT employee_id FROM "StorageFile" WHERE id = ${id} FOR UPDATE`;
        if (!locked) return { status: 'missing' };
        const before = (
            await tx.storageFileShare.findMany({
                where: { file_id: id },
                select: { employee_id: true },
                orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
            })
        ).map((share) => share.employee_id);
        if (locked.employee_id !== employeeId) return { status: 'foreign', shared: before.includes(employeeId) };
        if (shared_ids) {
            await tx.storageFileShare.deleteMany({ where: { file_id: id, employee_id: { notIn: shared_ids } } });
            await tx.storageFileShare.createMany({
                data: shared_ids
                    .filter((sharedId) => !before.includes(sharedId))
                    .map((sharedId) => ({ file_id: id, employee_id: sharedId })),
                skipDuplicates: true,
            });
        }
        const row = await tx.storageFile.update({
            where: { id },
            data: {
                ...(name !== undefined ? { name } : {}),
                ...(isPublic !== undefined ? { public: isPublic } : {}),
                updated_at: new Date(),
            },
            select: STORAGE_FILE_SELECT,
        });
        return { status: 'saved', row, before, after: row.shares.map((share) => share.employee_id) };
    });

export type StorageDeleteWrite =
    | { status: 'missing' }
    | { status: 'foreign'; shared: boolean }
    | { status: 'removed'; data: string; shared_ids: string[] };

export const deleteStorageFileRow = (id: string, employeeId: string): Promise<StorageDeleteWrite> =>
    prisma.$transaction(async (tx): Promise<StorageDeleteWrite> => {
        const file = await tx.storageFile.findUnique({
            where: { id },
            select: { employee_id: true, data: true, shares: { select: { employee_id: true } } },
        });
        if (!file) return { status: 'missing' };
        if (file.employee_id !== employeeId)
            return { status: 'foreign', shared: file.shares.some((share) => share.employee_id === employeeId) };
        if (!(await tx.storageFile.deleteMany({ where: { id } })).count) return { status: 'missing' };
        return { status: 'removed', data: file.data, shared_ids: file.shares.map((share) => share.employee_id) };
    });
