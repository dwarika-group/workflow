import fs from 'fs';
import { STEP_COLOR_VALUES } from 'util/stepColors';
import path from 'path';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import express from 'express';
import cookie from 'cookie';
import { prisma } from 'config/database.config';
import { dropByPattern, redis } from 'config/cache.config';
import { blacklistAccessToken, generateTokens, invalidatePermissions, invalidateUser } from 'util/token.util';
import { generateFilename } from 'util/file.util';
import { DELETION_JOBS, DELETION_QUEUE } from 'util/fileDeletionQueue.util';
import { STORAGE_GB } from 'util/storageLimits';
import storage from 'modules/storage/storage.routes';
import { readStorageSummary } from 'modules/storage/storage.service';
import { errorHandler } from 'middleware/error.middleware';
import { createScope, createEmployee } from '../fixtures';
import { drainFileDeletions } from '../drainFileDeletions';

const emitToUsers = vi.hoisted(() => vi.fn());
vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToUsers,
}));

const UPLOADS = path.join(__dirname, '../../uploads/storage');

interface StoredRow {
    id: string;
    employee_id: string;
    name: string;
    size: number;
    mime: string;
    public?: boolean;
    recipient_ids?: string[];
    suspended?: boolean;
    created_at: string;
    updated_at: string;
}

interface Uploaded {
    files: StoredRow[];
    storage?: { used: number; left: number; limit: number };
}

interface ListBody {
    files: StoredRow[];
    pagination: { current_page: number; total_pages: number; has_next: boolean };
}

let scope = createScope();
let server: http.Server;
let baseUrl = '';

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'storage-routes-test-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'storage-routes-test-refresh');
    const app = express();
    app.use((req, _res, next) => {
        req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
        next();
    });
    app.use(express.json());
    app.use('/storage', storage);
    app.use(errorHandler);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/storage`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await new Promise((resolve) => server.close(resolve));
});

afterEach(async () => {
    emitToUsers.mockClear();
    await prisma.storageFile.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await Promise.all(
        scope.employeeIds.map((id) => fs.promises.rm(path.join(UPLOADS, id), { recursive: true, force: true })),
    );
    const jobs = Object.keys(await redis.hgetall(DELETION_JOBS)).filter((key) =>
        scope.employeeIds.some((id) => key.startsWith(`storage/${id}/`)),
    );
    if (jobs.length) await Promise.all([redis.hdel(DELETION_JOBS, ...jobs), redis.zrem(DELETION_QUEUE, ...jobs)]);
    await Promise.all(['v1:storage:owned:*', 'v1:storage:received:*', 'v1:storage:item:*'].map(dropByPattern));
    await Promise.all(scope.employeeIds.flatMap((id) => [invalidatePermissions(id), invalidateUser(id)]));
    await scope.cleanup();
    scope = createScope();
});

const grantStorage = async (employeeId: string, amount = 1) => {
    await prisma.employeePermission.create({
        data: { employee_id: employeeId, name: 'STORAGE', status: 'WRITE', amount },
    });
    await prisma.employee.update({ where: { id: employeeId }, data: { storage: amount } });
    await invalidatePermissions(employeeId);
};

const signin = async (label: string, granted = true) => {
    const employee = await createEmployee(scope, label);
    if (granted) await grantStorage(employee.id);
    const { access_token } = await generateTokens({ id: employee.id });
    const csrf = 'storage-routes-csrf';
    const headers = { cookie: `access=${access_token}; csrf=${csrf}`, 'x-csrf-token': csrf };
    const call = (method: string, route: string, body?: unknown) =>
        fetch(`${baseUrl}${route}`, {
            method,
            headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
    const upload = (files: { name: string; bytes?: string; type?: string }[]) => {
        const form = new FormData();
        for (const { name, bytes = 'storage-bytes', type = 'application/pdf' } of files)
            form.append('files', new Blob([bytes], { type }), name);
        return fetch(`${baseUrl}/create`, { method: 'POST', headers, body: form });
    };
    return { employee, call, upload };
};

type Session = Awaited<ReturnType<typeof signin>>;

const json = async <T>(res: Response) => (await res.json()) as { success: boolean; message?: string; data: T };

const uploadOne = async (session: Session, name: string, bytes = 'storage-bytes', type = 'application/pdf') => {
    const res = await session.upload([{ name, bytes, type }]);
    expect(res.status).toBe(201);
    return (await json<Uploaded>(res)).data.files[0]!;
};

const listOf = async (session: Session, query: string) => {
    const res = await session.call('GET', `/list?${query}`);
    expect(res.status, query).toBe(200);
    return (await json<ListBody>(res)).data;
};

const searchOf = async (session: Session, query: string) => {
    const res = await session.call('GET', `/search?${query}`);
    expect(res.status, query).toBe(200);
    return (await json<ListBody>(res)).data.files.map(({ id }) => id);
};

const share = (owner: Session, id: string, recipientIds: string[]) =>
    owner.call('PUT', `/${id}/modify`, { recipient_ids: recipientIds });

const anonymous = (route: string) => fetch(`${baseUrl}${route}`);

const ids = (files: { id: string }[]) => files.map(({ id }) => id);

describe('storage access', () => {
    it('refuses every slug when the Storage switch is off', async () => {
        const stranger = await signin('storage off', false);
        const missing = 'cmissingstoragefile000000';
        const responses = [
            await stranger.call('GET', '/list'),
            await stranger.call('GET', '/search?q=file'),
            await stranger.upload([{ name: 'a.pdf' }]),
            await stranger.call('PUT', `/${missing}/modify`, { name: 'x' }),
            await stranger.call('DELETE', `/${missing}/remove`),
        ];
        for (const res of responses) {
            expect(res.status).toBe(403);
            expect((await json(res)).message).toBe('Access denied for this action.');
        }
    });
});

describe('storage uploads', () => {
    it('stores several files with their size and type and claims the upload hold', async () => {
        const owner = await signin('storage uploader');
        const res = await owner.upload([
            { name: 'report.pdf', bytes: 'pdf-bytes' },
            { name: 'photo.png', bytes: 'png-image-bytes', type: 'image/png' },
        ]);
        expect(res.status).toBe(201);
        const body = await json<Uploaded>(res);
        expect(body.message).toBe('Files uploaded.');
        expect(body.data.storage).toMatchObject({ used: 24, left: STORAGE_GB - 24, limit: STORAGE_GB });
        expect(body.data.files).toEqual([
            expect.objectContaining({
                name: 'report.pdf',
                size: 9,
                mime: 'application/pdf',
                public: false,
                recipient_ids: [],
            }),
            expect.objectContaining({
                name: 'photo.png',
                size: 15,
                mime: 'image/png',
                public: false,
                recipient_ids: [],
            }),
        ]);
        const rows = await prisma.storageFile.findMany({
            where: { employee_id: owner.employee.id },
            select: { data: true, size: true },
        });
        expect(rows).toHaveLength(2);
        for (const { data } of rows) {
            expect(data).toMatch(/^\d{26}\.(pdf|png)$/);
            expect(fs.existsSync(path.join(UPLOADS, owner.employee.id, data))).toBe(true);
            expect(await redis.hget(DELETION_JOBS, `storage/${owner.employee.id}/${data}`)).toBeNull();
        }
        expect(emitToUsers).toHaveBeenCalledWith([owner.employee.id], 'storage:owned:create', {
            file: expect.objectContaining({ name: 'report.pdf' }),
            storage: body.data.storage,
        });
    });

    it('uses the single message, keeps UTF-8 names and falls back to bin without an extension', async () => {
        const owner = await signin('storage names');
        const res = await owner.upload([{ name: 'résumé 文件.pdf' }]);
        expect(res.status).toBe(201);
        const body = await json<Uploaded>(res);
        expect(body.message).toBe('File uploaded.');
        expect(body.data.files[0]!.name).toBe('résumé 文件.pdf');

        const plain = await uploadOne(owner, 'README', 'readme', 'application/octet-stream');
        expect(plain.name).toBe('README');
        const row = await prisma.storageFile.findUnique({ where: { id: plain.id }, select: { data: true } });
        expect(row!.data).toMatch(/^\d{26}\.bin$/);
    });

    it('refuses an upload that does not fit and writes nothing', async () => {
        const owner = await signin('storage full');
        await prisma.storageFile.create({
            data: {
                employee_id: owner.employee.id,
                data: generateFilename('bin'),
                name: 'big.bin',
                mime: 'application/octet-stream',
                size: STORAGE_GB - 10,
            },
        });
        const res = await owner.upload([{ name: 'extra.pdf', bytes: 'x'.repeat(20) }]);
        expect(res.status).toBe(409);
        expect((await json(res)).message).toBe('Only 10 B left.');
        expect(await prisma.storageFile.count({ where: { employee_id: owner.employee.id } })).toBe(1);
        expect(fs.existsSync(path.join(UPLOADS, owner.employee.id))).toBe(false);
    });

    it('asks for a file and refuses more than ten at once', async () => {
        const owner = await signin('storage empty upload');
        const none = await owner.upload([]);
        expect(none.status).toBe(422);
        expect((await json(none)).message).toBe('File is required.');

        const many = await owner.upload(Array.from({ length: 11 }, (_, index) => ({ name: `f${index}.pdf` })));
        expect(many.status).toBe(413);
        expect(await prisma.storageFile.count({ where: { employee_id: owner.employee.id } })).toBe(0);
    });
});

describe('storage lists and search', () => {
    it('lists own files on owned and received files on received, in both orders and by year', async () => {
        const owner = await signin('storage list owner');
        const recipient = await signin('storage list recipient');
        const first = await uploadOne(owner, 'first.pdf');
        const second = await uploadOne(owner, 'second.pdf');
        const foreign = await uploadOne(recipient, 'foreign.pdf');
        expect((await share(owner, first.id, [recipient.employee.id])).status).toBe(200);

        const owned = await listOf(owner, 'tab=owned');
        expect(ids(owned.files)).toEqual([second.id, first.id]);
        expect(owned.pagination).toEqual({ current_page: 1, total_pages: 1, has_next: false });
        expect(ids((await listOf(owner, 'tab=owned&order=OLD')).files)).toEqual([first.id, second.id]);
        expect(ids((await listOf(owner, `year=${new Date().getUTCFullYear()}`)).files)).toEqual([second.id, first.id]);
        expect((await listOf(owner, 'year=2000')).files).toEqual([]);

        const received = await listOf(recipient, 'tab=received');
        expect(ids(received.files)).toEqual([first.id]);
        expect(received.files[0]).toMatchObject({ id: first.id, employee_id: owner.employee.id, suspended: false });
        expect(received.files[0]).not.toHaveProperty('public');
        expect(received.files[0]).not.toHaveProperty('recipient_ids');
        expect(ids((await listOf(recipient, 'tab=owned')).files)).toEqual([foreign.id]);
    });

    it('searches names on owned, owners on received and the status labels', async () => {
        const owner = await signin('storage search owner');
        const recipient = await signin('storage search recipient');
        const quarterly = await uploadOne(owner, 'quarterly-ledger.pdf');
        const holiday = await uploadOne(owner, 'holiday-plan.pdf');
        const brochure = await uploadOne(owner, 'brochure.pdf');
        await share(owner, holiday.id, [recipient.employee.id]);
        await owner.call('PUT', `/${brochure.id}/modify`, { public: true, recipient_ids: [recipient.employee.id] });

        expect(await searchOf(owner, 'tab=owned&q=quarterly')).toEqual([quarterly.id]);
        expect(await searchOf(owner, 'tab=owned&q=private')).toEqual([quarterly.id]);
        expect(await searchOf(owner, 'tab=owned&q=shared')).toEqual([holiday.id]);
        expect(await searchOf(owner, 'tab=owned&q=public')).toEqual([brochure.id]);
        expect(await searchOf(owner, `tab=owned&q="${recipient.employee.name.toLowerCase()}"`)).toEqual([
            brochure.id,
            holiday.id,
        ]);
        expect(await searchOf(recipient, `tab=received&q="${owner.employee.name.toLowerCase()}"`)).toEqual([
            brochure.id,
            holiday.id,
        ]);
        expect(await searchOf(recipient, 'tab=received&q=quarterly')).toEqual([]);
        expect(await searchOf(recipient, 'tab=received&q=received')).toEqual([brochure.id, holiday.id]);
        expect(await searchOf(recipient, 'tab=received&q=shared')).toEqual([]);
    });

    it('finds files by marker number or full code, alongside name matches', async () => {
        const owner = await signin('storage marker search owner');
        const recipient = await signin('storage marker search recipient');
        const marked = await uploadOne(owner, 'marked.pdf');
        const named = await uploadOne(owner, 'report 250.pdf');
        await uploadOne(owner, 'other.pdf');
        await owner.call('PUT', `/${marked.id}/modify`, { color: STEP_COLOR_VALUES[249] });
        await share(owner, marked.id, [recipient.employee.id]);

        expect(await searchOf(owner, 'tab=owned&q=c-250')).toEqual([marked.id]);
        expect(await searchOf(owner, 'tab=owned&q=C-250')).toEqual([marked.id]);
        expect((await searchOf(owner, 'tab=owned&q=250')).sort()).toEqual([marked.id, named.id].sort());
        expect(await searchOf(owner, 'tab=owned&q=c-249')).toEqual([]);
        expect(await searchOf(owner, 'tab=owned&q=c-251')).toEqual([]);
        expect(await searchOf(recipient, 'tab=received&q=c-250')).toEqual([]);
    });
});

describe('storage modify and show', () => {
    it('renames for the owner and refuses recipients and strangers', async () => {
        const owner = await signin('storage rename owner');
        const recipient = await signin('storage rename recipient');
        const stranger = await signin('storage rename stranger');
        const file = await uploadOne(owner, 'draft.pdf');
        await share(owner, file.id, [recipient.employee.id]);

        const renamed = await owner.call('PUT', `/${file.id}/modify`, { name: 'final.pdf' });
        expect(renamed.status).toBe(200);
        const body = await json<StoredRow>(renamed);
        expect(body.message).toBe('File updated.');
        expect(body.data).toMatchObject({ name: 'final.pdf', recipient_ids: [recipient.employee.id] });

        const byRecipient = await recipient.call('PUT', `/${file.id}/modify`, { name: 'mine.pdf' });
        expect(byRecipient.status).toBe(403);
        expect((await json(byRecipient)).message).toBe('Only owner can modify.');
        const byStranger = await stranger.call('PUT', `/${file.id}/modify`, { name: 'mine.pdf' });
        expect(byStranger.status).toBe(404);
        expect((await json(byStranger)).message).toBe('File no longer exists.');

        const shown = await json<StoredRow>(await recipient.call('GET', `/${file.id}/show`));
        expect(shown.data).toMatchObject({ id: file.id, name: 'final.pdf', suspended: false });
        expect(shown.data).not.toHaveProperty('public');
        expect(shown.data).not.toHaveProperty('recipient_ids');
    });

    it('sets and clears the marker for the owner only and keeps it from recipients', async () => {
        const owner = await signin('storage marker owner');
        const recipient = await signin('storage marker recipient');
        const file = await uploadOne(owner, 'marked.pdf');
        expect(file).toMatchObject({ color: null });
        await share(owner, file.id, [recipient.employee.id]);

        const marked = await owner.call('PUT', `/${file.id}/modify`, { color: '#00A8FA' });
        expect(marked.status).toBe(200);
        expect((await json<StoredRow>(marked)).data).toMatchObject({ color: '#00A8FA', name: 'marked.pdf' });

        const bad = await owner.call('PUT', `/${file.id}/modify`, { color: 'blue' });
        expect(bad.status).toBe(422);
        const byRecipient = await recipient.call('PUT', `/${file.id}/modify`, { color: '#B5005E' });
        expect(byRecipient.status).toBe(403);

        const shown = await json<StoredRow>(await recipient.call('GET', `/${file.id}/show`));
        expect(shown.data).not.toHaveProperty('color');

        const cleared = await owner.call('PUT', `/${file.id}/modify`, { color: null });
        expect((await json<StoredRow>(cleared)).data).toMatchObject({ color: null });
    });

    it('refuses sharing with yourself or a deactivated employee', async () => {
        const owner = await signin('storage share owner');
        const gone = await createEmployee(scope, 'storage share gone');
        await prisma.employee.update({ where: { id: gone.id }, data: { deleted_at: new Date() } });
        const file = await uploadOne(owner, 'share.pdf');

        const self = await share(owner, file.id, [owner.employee.id]);
        expect(self.status).toBe(422);
        expect((await json(self)).message).toBe('Cannot share file with yourself.');
        const deactivated = await share(owner, file.id, [gone.id]);
        expect(deactivated.status).toBe(422);
        expect((await json(deactivated)).message).toBe('Recipient no longer exists.');
    });

    it('shows the owner shape, hides private files and serves public downloads with the current name', async () => {
        const owner = await signin('storage show owner');
        const stranger = await signin('storage show stranger');
        const file = await uploadOne(owner, 'notes.pdf', 'note-bytes');

        const own = await json<StoredRow>(await owner.call('GET', `/${file.id}/show`));
        expect(own.data).toMatchObject({ id: file.id, public: false, recipient_ids: [], mime: 'application/pdf' });

        const hidden = await stranger.call('GET', `/${file.id}/show`);
        expect(hidden.status).toBe(404);
        expect((await json(hidden)).message).toBe('File could not be found.');
        expect((await anonymous(`/${file.id}/show`)).status).toBe(404);
        expect((await anonymous(`/${file.id}/show?download=1`)).status).toBe(404);

        await owner.call('PUT', `/${file.id}/modify`, { public: true });
        const open = await anonymous(`/${file.id}/show`);
        expect(open.status).toBe(200);
        expect((await json<StoredRow>(open)).data).toMatchObject({ id: file.id, suspended: false });

        const download = await anonymous(`/${file.id}/show?download=1`);
        expect(download.status).toBe(200);
        expect(download.headers.get('content-type')).toContain('application/pdf');
        expect(download.headers.get('content-disposition')).toContain('notes.pdf');
        expect(download.headers.get('cache-control')).toBe('private, no-store');
        expect(await download.text()).toBe('note-bytes');

        await owner.call('PUT', `/${file.id}/modify`, { name: 'renamed notes.pdf' });
        const renamed = await owner.call('GET', `/${file.id}/show?download=1`);
        expect(renamed.headers.get('content-disposition')).toContain('renamed notes.pdf');
        await renamed.arrayBuffer();
    });

    it('treats a revoked or garbage access cookie as anonymous on show', async () => {
        const owner = await signin('storage cookie owner');
        const holder = await createEmployee(scope, 'storage cookie holder');
        const { access_token } = await generateTokens({ id: holder.id });
        await blacklistAccessToken(access_token);
        const open = await uploadOne(owner, 'open.pdf', 'open-bytes');
        const closed = await uploadOne(owner, 'closed.pdf', 'closed-bytes');
        await owner.call('PUT', `/${open.id}/modify`, { public: true });

        for (const value of [access_token, 'not-a-token']) {
            const headers = { cookie: `access=${value}` };
            const download = await fetch(`${baseUrl}/${open.id}/show?download=1`, { headers });
            expect(download.status).toBe(200);
            expect(await download.text()).toBe('open-bytes');
            const hidden = await fetch(`${baseUrl}/${closed.id}/show?download=1`, { headers });
            expect(hidden.status).toBe(404);
            await hidden.arrayBuffer();
        }
    });
});

describe('storage suspension', () => {
    const expectSuspended = async (owner: Session, recipient: Session, id: string, ownerStatus: number) => {
        const received = await listOf(recipient, 'tab=received');
        expect(received.files).toEqual([expect.objectContaining({ id, suspended: true })]);
        expect((await recipient.call('GET', `/${id}/show`)).status).toBe(404);
        expect((await recipient.call('GET', `/${id}/show?download=1`)).status).toBe(404);
        expect((await anonymous(`/${id}/show`)).status).toBe(404);
        expect((await owner.call('GET', '/list')).status).toBe(ownerStatus);
    };

    const expectRestored = async (owner: Session, recipient: Session, id: string) => {
        const received = await listOf(recipient, 'tab=received');
        expect(received.files).toEqual([expect.objectContaining({ id, suspended: false })]);
        expect((await recipient.call('GET', `/${id}/show`)).status).toBe(200);
        const download = await recipient.call('GET', `/${id}/show?download=1`);
        expect(download.status).toBe(200);
        await download.arrayBuffer();
        expect((await anonymous(`/${id}/show`)).status).toBe(200);
        expect((await owner.call('GET', '/list')).status).toBe(200);
    };

    it('blocks access while the owner switch is off and restores it when switched back on', async () => {
        const owner = await signin('storage suspended owner');
        const recipient = await signin('storage suspended recipient');
        const file = await uploadOne(owner, 'suspended.pdf');
        await owner.call('PUT', `/${file.id}/modify`, { public: true, recipient_ids: [recipient.employee.id] });
        await expectRestored(owner, recipient, file.id);

        await prisma.employeePermission.deleteMany({ where: { employee_id: owner.employee.id, name: 'STORAGE' } });
        await invalidatePermissions(owner.employee.id);
        await expectSuspended(owner, recipient, file.id, 403);

        await grantStorage(owner.employee.id);
        await expectRestored(owner, recipient, file.id);
    });

    it('blocks access while the owner account is deactivated', async () => {
        const owner = await signin('storage deactivated owner');
        const recipient = await signin('storage deactivated recipient');
        const file = await uploadOne(owner, 'deactivated.pdf');
        await owner.call('PUT', `/${file.id}/modify`, { public: true, recipient_ids: [recipient.employee.id] });

        await prisma.employee.update({ where: { id: owner.employee.id }, data: { deleted_at: new Date() } });
        await invalidateUser(owner.employee.id);
        await expectSuspended(owner, recipient, file.id, 401);

        await prisma.employee.update({ where: { id: owner.employee.id }, data: { deleted_at: null } });
        await invalidateUser(owner.employee.id);
        await expectRestored(owner, recipient, file.id);
    });
});

describe('storage remove', () => {
    it('lets the owner remove, queues the file deletion and frees the space at once', async () => {
        const owner = await signin('storage remove owner');
        const recipient = await signin('storage remove recipient');
        const file = await uploadOne(owner, 'remove.pdf', 'remove-bytes');
        await share(owner, file.id, [recipient.employee.id]);
        const { data } = (await prisma.storageFile.findUnique({ where: { id: file.id }, select: { data: true } }))!;
        const stored = path.join(UPLOADS, owner.employee.id, data);
        expect((await readStorageSummary(owner.employee.id))?.used).toBe(12);

        emitToUsers.mockClear();
        expect((await owner.call('DELETE', `/${file.id}/remove`)).status).toBe(204);
        expect(emitToUsers).toHaveBeenCalledWith([owner.employee.id], 'storage:owned:remove', {
            id: file.id,
            storage: expect.objectContaining({ used: 0, left: STORAGE_GB }),
        });
        expect(emitToUsers).toHaveBeenCalledWith([recipient.employee.id], 'storage:received:remove', { id: file.id });
        expect((await owner.call('DELETE', `/${file.id}/remove`)).status).toBe(204);
        expect((await readStorageSummary(owner.employee.id))?.used).toBe(0);

        expect(await redis.hget(DELETION_JOBS, `storage/${owner.employee.id}/${data}`)).not.toBeNull();
        expect(fs.existsSync(stored)).toBe(true);
        await drainFileDeletions();
        expect(fs.existsSync(stored)).toBe(false);
    });

    it('lets a recipient remove themselves from the share and tells the owner', async () => {
        const owner = await signin('storage leave owner');
        const recipient = await signin('storage leave recipient');
        const other = await signin('storage leave other');
        const file = await uploadOne(owner, 'leave.pdf', 'leave-bytes');
        await share(owner, file.id, [recipient.employee.id, other.employee.id]);

        emitToUsers.mockClear();
        expect((await recipient.call('DELETE', `/${file.id}/remove`)).status).toBe(204);
        expect(emitToUsers).toHaveBeenCalledWith([recipient.employee.id], 'storage:received:remove', { id: file.id });
        expect(emitToUsers).toHaveBeenCalledWith([owner.employee.id], 'storage:owned:modify', {
            file: expect.objectContaining({ id: file.id, recipient_ids: [other.employee.id] }),
        });
        expect(emitToUsers).not.toHaveBeenCalledWith(expect.anything(), 'storage:owned:remove', expect.anything());

        const row = await prisma.storageFile.findUnique({ where: { id: file.id }, select: { recipients: true } });
        expect(row?.recipients.map((r) => r.recipient_id)).toEqual([other.employee.id]);
        expect(ids((await listOf(recipient, 'tab=received')).files)).not.toContain(file.id);
        expect(ids((await listOf(other, 'tab=received')).files)).toContain(file.id);
        const owned = (await listOf(owner, 'tab=owned')).files as { id: string; recipient_ids: string[] }[];
        expect(owned.find((item) => item.id === file.id)?.recipient_ids).toEqual([other.employee.id]);

        emitToUsers.mockClear();
        expect((await recipient.call('DELETE', `/${file.id}/remove`)).status).toBe(204);
        expect(emitToUsers).not.toHaveBeenCalled();
    });
});

describe('storage sockets', () => {
    it('tells added, kept and removed recipients about share changes', async () => {
        const owner = await signin('storage socket owner');
        const kept = await signin('storage socket kept');
        const dropped = await signin('storage socket dropped');
        const added = await signin('storage socket added');
        const file = await uploadOne(owner, 'socket.pdf');
        await share(owner, file.id, [kept.employee.id, dropped.employee.id]);

        emitToUsers.mockClear();
        await owner.call('PUT', `/${file.id}/modify`, {
            name: 'socket renamed.pdf',
            recipient_ids: [kept.employee.id, added.employee.id],
        });
        const received = expect.objectContaining({ id: file.id, name: 'socket renamed.pdf', suspended: false });
        expect(emitToUsers).toHaveBeenCalledWith([owner.employee.id], 'storage:owned:modify', {
            file: expect.objectContaining({ id: file.id, recipient_ids: [kept.employee.id, added.employee.id] }),
        });
        expect(emitToUsers).toHaveBeenCalledWith([added.employee.id], 'storage:received:create', { file: received });
        expect(emitToUsers).toHaveBeenCalledWith([kept.employee.id], 'storage:received:modify', { file: received });
        expect(emitToUsers).toHaveBeenCalledWith([dropped.employee.id], 'storage:received:remove', { id: file.id });
        for (const [, event, payload] of emitToUsers.mock.calls as [string[], string, { file?: object }][]) {
            if (event.startsWith('storage:received:') && payload.file) {
                expect(payload.file).not.toHaveProperty('public');
                expect(payload.file).not.toHaveProperty('recipient_ids');
            }
        }
    });
});
