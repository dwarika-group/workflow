import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { dropByPattern, redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { DELETION_JOBS, DELETION_QUEUE } from 'util/fileDeletionQueue.util';
import { invalidatePermissions } from 'util/token.util';
import { updateEmployee } from 'modules/employees/employees.service';
import type { UpdateBody } from 'modules/employees/employees.validation';
import {
    authorizeStorageFile,
    createStorageFiles,
    listStorageFiles,
    modifyStorageFile,
    readStorageFile,
    removeStorageFile,
    searchStorageFiles,
} from 'modules/storage/storage.service';
import { STORAGE_ITEM_KEY, STORAGE_LIST_KEY, STORAGE_SEARCH_KEY } from 'modules/storage/storage.constants';
import {
    invalidateAllStorageSearches,
    invalidateStorageLists,
    invalidateStorageSearches,
} from 'modules/storage/storage.cache';
import { createEmployee, createScope } from '../fixtures';

vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToUsers: vi.fn(),
}));

const UPLOADS = path.join(__dirname, '../../uploads/storage');
const DELETIONS = 'v1:storage:deletions:queue';

let scope = createScope();
const temps: string[] = [];

afterEach(async () => {
    await prisma.storageFile.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await Promise.all([
        ...scope.employeeIds.map((id) => fs.promises.rm(path.join(UPLOADS, id), { recursive: true, force: true })),
        ...temps.splice(0).map((temp) => fs.promises.rm(temp, { force: true })),
    ]);
    const jobs = Object.keys(await redis.hgetall(DELETION_JOBS)).filter((key) =>
        scope.employeeIds.some((id) => key.startsWith(`storage/${id}/`)),
    );
    if (jobs.length) await Promise.all([redis.hdel(DELETION_JOBS, ...jobs), redis.zrem(DELETION_QUEUE, ...jobs)]);
    await Promise.all(['v1:storage:owned:*', 'v1:storage:received:*', 'v1:storage:item:*'].map(dropByPattern));
    await Promise.all(scope.employeeIds.map(invalidatePermissions));
    await scope.cleanup();
    scope = createScope();
});

const storageEmployee = async (label: string) => {
    const employee = await createEmployee(scope, label);
    await prisma.employeePermission.create({
        data: { employee_id: employee.id, name: 'STORAGE', status: 'WRITE', amount: 1 },
    });
    await prisma.employee.update({ where: { id: employee.id }, data: { storage: 1 } });
    return employee;
};

const multerFile = (name: string, bytes = 'cache-bytes'): Express.Multer.File => {
    const temp = path.join(os.tmpdir(), `storage-cache-${Date.now()}-${Math.random().toString(36).slice(2)}`);
    fs.writeFileSync(temp, bytes);
    temps.push(temp);
    return {
        fieldname: 'files',
        originalname: name,
        encoding: '7bit',
        mimetype: 'application/pdf',
        size: Buffer.byteLength(bytes),
        destination: os.tmpdir(),
        filename: path.basename(temp),
        path: temp,
        buffer: Buffer.alloc(0),
    } as Express.Multer.File;
};

const upload = async (ownerId: string, name: string) => (await createStorageFiles(ownerId, [multerFile(name)]))[0]!;

const ownedKey = (id: string) => STORAGE_LIST_KEY('owned', id, undefined, 'NEW');
const receivedKey = (id: string) => STORAGE_LIST_KEY('received', id, undefined, 'NEW');

describe('storage cache', () => {
    it('caches the owned list, drops it on create and refreshes renamed items in place', async () => {
        const owner = await storageEmployee('cache owner');
        await listStorageFiles(owner.id);
        expect(await redis.exists(ownedKey(owner.id))).toBe(1);

        const file = await upload(owner.id, 'cached.pdf');
        expect(await redis.exists(ownedKey(owner.id))).toBe(0);
        expect(JSON.parse((await redisRecord.get(STORAGE_ITEM_KEY(file.id)))!)).toMatchObject({
            id: file.id,
            name: 'cached.pdf',
            public: false,
            recipient_ids: [],
        });

        expect((await listStorageFiles(owner.id)).files.map(({ id }) => id)).toEqual([file.id]);
        await modifyStorageFile(file.id, owner.id, { name: 'renamed.pdf' });
        expect(await redis.exists(ownedKey(owner.id))).toBe(1);
        expect(JSON.parse((await redisRecord.get(STORAGE_ITEM_KEY(file.id)))!)).toMatchObject({ name: 'renamed.pdf' });
        expect((await listStorageFiles(owner.id)).files).toEqual([expect.objectContaining({ name: 'renamed.pdf' })]);
    });

    it('drops the recipient list on share and unshare', async () => {
        const owner = await storageEmployee('cache share owner');
        const recipient = await storageEmployee('cache share recipient');
        const file = await upload(owner.id, 'shared.pdf');

        expect((await listStorageFiles(recipient.id, 'received')).files).toEqual([]);
        expect(await redis.exists(receivedKey(recipient.id))).toBe(1);
        await modifyStorageFile(file.id, owner.id, { recipient_ids: [recipient.id] });
        expect(await redis.exists(receivedKey(recipient.id))).toBe(0);
        expect((await listStorageFiles(recipient.id, 'received')).files.map(({ id }) => id)).toEqual([file.id]);

        await modifyStorageFile(file.id, owner.id, { recipient_ids: [] });
        expect(await redis.exists(receivedKey(recipient.id))).toBe(0);
        expect((await listStorageFiles(recipient.id, 'received')).files).toEqual([]);
    });

    it('shows a public toggle at once and computes suspension live', async () => {
        const owner = await storageEmployee('cache public owner');
        const recipient = await storageEmployee('cache public recipient');
        const file = await upload(owner.id, 'public.pdf');
        await expect(authorizeStorageFile(file.id, null)).rejects.toMatchObject({ code: 404 });

        await modifyStorageFile(file.id, owner.id, { public: true, recipient_ids: [recipient.id] });
        const anonymous = await authorizeStorageFile(file.id, null);
        expect(await readStorageFile(anonymous, null)).toMatchObject({ id: file.id, suspended: false });
        expect(await readStorageFile(await authorizeStorageFile(file.id, owner.id), owner.id)).toMatchObject({
            public: true,
            recipient_ids: [recipient.id],
        });

        expect((await listStorageFiles(recipient.id, 'received')).files).toEqual([
            expect.objectContaining({ id: file.id, suspended: false }),
        ]);
        await prisma.employeePermission.deleteMany({ where: { employee_id: owner.id, name: 'STORAGE' } });
        expect(await redis.exists(receivedKey(recipient.id))).toBe(1);
        expect((await listStorageFiles(recipient.id, 'received')).files).toEqual([
            expect.objectContaining({ id: file.id, suspended: true }),
        ]);
        await expect(authorizeStorageFile(file.id, recipient.id)).rejects.toMatchObject({ code: 404 });
    });

    it('drops the item and the lists on remove', async () => {
        const owner = await storageEmployee('cache remove owner');
        const recipient = await storageEmployee('cache remove recipient');
        const file = await upload(owner.id, 'remove.pdf');
        await modifyStorageFile(file.id, owner.id, { recipient_ids: [recipient.id] });
        await listStorageFiles(owner.id);
        await listStorageFiles(recipient.id, 'received');

        expect(await removeStorageFile(file.id, owner.id)).toEqual({
            kind: 'deleted',
            id: file.id,
            recipient_ids: [recipient.id],
        });
        expect(await redis.exists(STORAGE_ITEM_KEY(file.id))).toBe(0);
        expect(await redis.exists(ownedKey(owner.id))).toBe(0);
        expect(await redis.exists(receivedKey(recipient.id))).toBe(0);
        expect(await removeStorageFile(file.id, owner.id)).toBeNull();
    });

    it('drops the recipient list and refreshes the item when a recipient removes themselves', async () => {
        const owner = await storageEmployee('cache leave owner');
        const recipient = await storageEmployee('cache leave recipient');
        const file = await upload(owner.id, 'leave.pdf');
        await modifyStorageFile(file.id, owner.id, { recipient_ids: [recipient.id] });
        await listStorageFiles(recipient.id, 'received');
        expect(await redis.exists(receivedKey(recipient.id))).toBe(1);

        const left = await removeStorageFile(file.id, recipient.id);
        expect(left).toMatchObject({ kind: 'left', id: file.id, file: { recipient_ids: [] } });
        expect(await redis.exists(receivedKey(recipient.id))).toBe(0);
        expect(await redis.exists(STORAGE_ITEM_KEY(file.id))).toBe(1);
        expect(await removeStorageFile(file.id, recipient.id)).toBeNull();
        expect(await prisma.storageFile.count({ where: { id: file.id } })).toBe(1);
    });

    it('drops storage searches when an employee name changes and never touches the deletion queue', async () => {
        const owner = await storageEmployee('cache search owner');
        const file = await upload(owner.id, 'search.pdf');
        await searchStorageFiles(owner.id, 'search');
        const searchKey = STORAGE_SEARCH_KEY('owned', owner.id, undefined, 'NEW', ['search']);
        expect(await redis.exists(searchKey)).toBe(1);

        await updateEmployee(owner.id, { name: `${owner.name} renamed` } as UpdateBody, true);
        expect(await redis.exists(searchKey)).toBe(0);

        await removeStorageFile(file.id, owner.id);
        expect(await redis.exists(DELETIONS)).toBe(1);
        await Promise.all([
            invalidateAllStorageSearches(),
            invalidateStorageLists('owned', [owner.id]),
            invalidateStorageLists('received', [owner.id]),
            invalidateStorageSearches('received', [owner.id]),
        ]);
        expect(await redis.exists(DELETIONS)).toBe(1);
    });
});
