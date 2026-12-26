import fs from 'fs';
import path from 'path';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import app from 'core/app';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { prisma } from 'config/database.config';
import { APP_KEY } from 'config/env.config';
import { generateTokens } from 'util/token.util';
import { DELETION_JOBS, DELETION_QUEUE } from 'util/fileDeletionQueue.util';
import {
    DEVICE_SCREENSAVER_MAX,
    DEVICE_SCREENSAVER_NAME_MAX,
    DEVICE_SCREENSAVER_SIZE_MAX,
    SCREENSAVER_MESSAGES,
} from 'util/deviceScreensavers';
import {
    DEVICE_ITEM_KEY,
    DEVICE_ORDERS,
    DEVICE_PAIR_KEY,
    DEVICE_REFRESH_TOKEN_KEY,
    DEVICE_ROOM,
    DEVICE_SCREENSAVER_ITEM_KEY,
    DEVICE_SCREENSAVERS_LIST_KEY,
    DEVICES_LIST_KEY,
} from 'modules/attendance/devices/devices.constants';
import { registerDevice } from 'modules/attendance/devices/devices.service';
import { deviceScreensaverFile } from 'modules/attendance/devices/devices.storage';
import { createEmployee, createScope } from '../fixtures';

const socketState = vi.hoisted(() => ({
    rooms: new Map<string, Set<string>>(),
    emitted: [] as { rooms: string | string[]; event: string; payload: unknown }[],
}));

vi.mock('core/socket', async (importOriginal) => {
    const original = await importOriginal<typeof import('core/socket')>();
    const namespace = {
        adapter: { rooms: socketState.rooms },
        in: () => ({ fetchSockets: async () => [] }),
        to: (rooms: string | string[]) => ({
            emit: (event: string, payload: unknown) => socketState.emitted.push({ rooms, event, payload }),
        }),
    };
    return { ...original, getDeviceNamespace: () => namespace };
});

const emitDeviceEvent = vi.hoisted(() => vi.fn(async (_event: string, _payload: unknown) => {}));
vi.mock('modules/attendance/devices/devices.socket', async (importOriginal) => ({
    ...(await importOriginal<typeof import('modules/attendance/devices/devices.socket')>()),
    emitDeviceEvent,
}));

vi.mock('middleware/limited.middleware', () => ({
    limited: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('middleware/activity.middleware', () => ({
    trackActivity: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const UPLOADS = path.join(__dirname, '../../uploads/attendance');
const FILE_NAME = /^\d{26}\.mp4$/;
const MISSING_ID = 'cmissingscreensaver000000';
const MISSING_FILE = '00000000000000000000000000.mp4';

let server: Server;
let origin: string;
const scope = createScope();
const deviceIds: string[] = [];
let adminHeaders: Record<string, string>;

beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const admin = await createEmployee(scope, 'screensaver admin');
    await prisma.employeePermission.create({ data: { employee_id: admin.id, name: 'ATTENDANCE', status: 'WRITE' } });
    const { access_token } = await generateTokens(admin);
    adminHeaders = {
        certificate: APP_KEY,
        cookie: `access=${access_token}; csrf=screensaver-csrf`,
        'x-csrf-token': 'screensaver-csrf',
    };
});

afterEach(() => {
    emitDeviceEvent.mockClear();
    socketState.rooms.clear();
    socketState.emitted.length = 0;
});

afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    const screensaverIds = (
        await prisma.attendanceDeviceScreensaver.findMany({
            where: { device_id: { in: deviceIds } },
            select: { id: true },
        })
    ).map(({ id }) => id);
    await prisma.attendanceDevice.deleteMany({ where: { id: { in: deviceIds } } });
    if (screensaverIds.length) await redis.del(...screensaverIds.map(DEVICE_SCREENSAVER_ITEM_KEY));
    if (deviceIds.length) {
        await redis.del(
            ...deviceIds.flatMap((id) => [
                DEVICE_ITEM_KEY(id),
                DEVICE_PAIR_KEY(id),
                DEVICE_REFRESH_TOKEN_KEY(id),
                DEVICE_SCREENSAVERS_LIST_KEY(id),
            ]),
        );
        const jobs = Object.keys(await redis.hgetall(DELETION_JOBS)).filter((key) =>
            deviceIds.some((id) => key.startsWith(`attendance/${id}/`)),
        );
        if (jobs.length) await Promise.all([redis.hdel(DELETION_JOBS, ...jobs), redis.zrem(DELETION_QUEUE, ...jobs)]);
    }
    await redis.del(...DEVICE_ORDERS.map(DEVICES_LIST_KEY));
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    await Promise.all(deviceIds.map((id) => fs.promises.rm(path.join(UPLOADS, id), { recursive: true, force: true })));
});

type Result = { status: number; json: Record<string, any> | null; bytes: Buffer | null };

const read = async (res: globalThis.Response): Promise<Result> => {
    const type = res.headers.get('content-type') ?? '';
    return {
        status: res.status,
        json: type.includes('json') ? ((await res.json()) as Record<string, any>) : null,
        bytes: type.includes('json') ? null : Buffer.from(await res.arrayBuffer()),
    };
};

const call = async (method: string, route: string, opts: { bearer?: string; admin?: boolean; body?: unknown } = {}) =>
    read(
        await fetch(origin + route, {
            method,
            headers: {
                ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
                ...(opts.bearer ? { authorization: `Bearer ${opts.bearer}` } : {}),
                ...(opts.admin ? adminHeaders : {}),
            },
            body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        }),
    );

const clip = (bytes: string | Uint8Array = 'mp4-bytes', type = 'video/mp4') =>
    new Blob([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], { type });

const send = async (method: string, route: string, fields: Record<string, string>, file?: Blob) => {
    const form = new FormData();
    Object.entries(fields).forEach(([key, value]) => form.append(key, value));
    if (file) form.append('file', file, 'clip.mp4');
    return read(await fetch(origin + route, { method, headers: adminHeaders, body: form }));
};

const base = (id: string) => `/attendance/devices/${id}/screensavers`;
const create = (id: string, name: string, file: Blob | null = clip()) =>
    send('POST', `${base(id)}/create`, { name }, file ?? undefined);
const modify = (id: string, filename: string, name: string, file?: Blob) =>
    send('PUT', `${base(id)}/${filename}/modify`, { name }, file);
const remove = (id: string, filename: string) => call('DELETE', `${base(id)}/${filename}/remove`, { admin: true });

const newDevice = async () => {
    const device = await registerDevice({
        name: `Test screensaver device ${deviceIds.length}`,
        timezone: 'Asia/Kolkata',
        status: 'ENABLED',
    });
    deviceIds.push(device.id);
    return device;
};

const pair = async (id: string) => {
    const code = (await call('POST', `/attendance/devices/${id}/code/generate`, { admin: true })).json!.data.code;
    const res = await call('POST', `/attendance/devices/${id}/code/verify`, { body: { code } });
    return res.json!.auth.access_token as string;
};

const webEvents = () =>
    JSON.parse(JSON.stringify(emitDeviceEvent.mock.calls.map(([event, payload]) => ({ event, payload })))) as {
        event: string;
        payload: unknown;
    }[];

const cachedValue = async (key: string) => {
    const value = await redisRecord.get(key);
    return typeof value === 'string' ? JSON.parse(value) : value;
};

const queued = async (deviceId: string, name: string) => {
    const job = await redis.hget(DELETION_JOBS, deviceScreensaverFile(deviceId, name).key);
    return job ? (JSON.parse(job) as { expires_at: number | null }) : null;
};

describe('web screensaver routes', () => {
    it('creates a row with its file in one request and stores it under the videos folder', async () => {
        const device = await newDevice();
        const res = await create(device.id, '  Welcome loop  ', clip('first'));
        expect(res.status).toBe(201);
        expect(res.json).toEqual({
            success: true,
            message: 'Screensaver uploaded.',
            data: {
                screensaver: { id: expect.any(String), name: 'Welcome loop', data: expect.stringMatching(FILE_NAME) },
            },
        });
        const { id, data } = res.json!.data.screensaver;
        const file = deviceScreensaverFile(device.id, data);
        expect(file.key).toBe(`attendance/${device.id}/videos/${data}`);
        expect(file.contentType).toBe('video/mp4');
        expect((await fs.promises.readFile(file.path)).toString()).toBe('first');
        expect(await queued(device.id, data)).toBeNull();
        expect(await prisma.attendanceDeviceScreensaver.findUnique({ where: { id } })).toMatchObject({
            device_id: device.id,
            name: 'Welcome loop',
            data,
        });
    });

    it('refuses a row without a file, a blank or long name and a wrong file type', async () => {
        const device = await newDevice();
        const noFile = await create(device.id, 'Loop', null);
        expect(noFile.status).toBe(422);
        expect(noFile.json!.message).toBe(SCREENSAVER_MESSAGES.missingFile);
        const blank = await create(device.id, '   ');
        expect(blank.status).toBe(422);
        const long = await create(device.id, 'x'.repeat(DEVICE_SCREENSAVER_NAME_MAX + 1));
        expect(long.status).toBe(422);
        const webm = await create(device.id, 'Loop', clip('x', 'video/webm'));
        expect(webm.status).toBe(415);
        expect(webm.json!.message).toBe(SCREENSAVER_MESSAGES.type);
        expect(await prisma.attendanceDeviceScreensaver.count({ where: { device_id: device.id } })).toBe(0);
        const missing = await create(MISSING_ID, 'Loop');
        expect(missing.status).toBe(404);
        expect(missing.json!.message).toBe('Device no longer exists.');
    });

    it('refuses a file over the size cap', async () => {
        const device = await newDevice();
        const res = await create(device.id, 'Big', clip(new Uint8Array(DEVICE_SCREENSAVER_SIZE_MAX + 1)));
        expect(res.status).toBe(413);
        expect(await prisma.attendanceDeviceScreensaver.count({ where: { device_id: device.id } })).toBe(0);
    });

    it(`stops at ${DEVICE_SCREENSAVER_MAX} rows`, async () => {
        const device = await newDevice();
        for (let i = 0; i < DEVICE_SCREENSAVER_MAX; i++)
            expect((await create(device.id, `Loop ${i}`)).status).toBe(201);
        const res = await create(device.id, 'One too many');
        expect(res.status).toBe(409);
        expect(res.json!.message).toBe('File exceeds the count limit.');
        expect(await prisma.attendanceDeviceScreensaver.count({ where: { device_id: device.id } })).toBe(
            DEVICE_SCREENSAVER_MAX,
        );
    });

    it('renames by file name, never replaces the file and removes the row', async () => {
        const device = await newDevice();
        const { id, data } = (await create(device.id, 'Loop')).json!.data.screensaver;

        const renamed = await call('PUT', `${base(device.id)}/${data}/modify`, {
            admin: true,
            body: { name: 'Renamed' },
        });
        expect(renamed.status).toBe(200);
        expect(renamed.json).toEqual({
            success: true,
            message: 'Screensaver updated.',
            data: { screensaver: { id, name: 'Renamed', data } },
        });
        const multipart = await modify(device.id, data, 'Again');
        expect(multipart.status).toBe(200);
        expect(multipart.json!.data.screensaver).toEqual({ id, name: 'Again', data });

        const withFile = await modify(device.id, data, 'Again', clip('second'));
        expect(withFile.status).toBe(413);
        expect(withFile.json!.message).toBe('Unexpected file was uploaded.');
        expect(await prisma.attendanceDeviceScreensaver.findUnique({ where: { id } })).toMatchObject({ data });

        expect((await modify(device.id, MISSING_FILE, 'Ok')).status).toBe(404);
        expect((await modify(device.id, MISSING_FILE, 'Ok')).json!.message).toBe('Screensaver no longer exists.');
        expect((await modify(device.id, data, ' ')).status).toBe(422);
        expect((await send('PUT', `${base(device.id)}/x.mp4/modify`, { name: 'Ok' })).status).toBe(422);
        expect((await modify(MISSING_ID, data, 'Ok')).status).toBe(404);

        expect((await remove(device.id, data)).status).toBe(204);
        expect(await prisma.attendanceDeviceScreensaver.findUnique({ where: { id } })).toBeNull();
        expect(await queued(device.id, data)).toMatchObject({ expires_at: null });
        expect((await remove(device.id, data)).status).toBe(204);
        expect((await call('DELETE', `${base(device.id)}/x.mp4/remove`, { admin: true })).status).toBe(422);
    });

    it('keeps file names unique per device', async () => {
        const device = await newDevice();
        const { data } = (await create(device.id, 'Loop')).json!.data.screensaver;
        await expect(
            prisma.attendanceDeviceScreensaver.create({ data: { device_id: device.id, name: 'Copy', data } }),
        ).rejects.toMatchObject({ code: 'P2002' });
    });

    it('keeps screensavers out of the device shape', async () => {
        const res = await call('POST', '/attendance/devices/create', {
            admin: true,
            body: { name: 'Test screensaver form', timezone: 'Asia/Kolkata', status: 'ENABLED' },
        });
        expect(res.status).toBe(201);
        const id = res.json!.data.id;
        deviceIds.push(id);
        expect(Object.keys(res.json!.data).sort()).toEqual(['created_at', 'id', 'name', 'status', 'timezone']);
        await create(id, 'Loop');
        expect(Object.keys(await cachedValue(DEVICE_ITEM_KEY(id))).sort()).toEqual([
            'created_at',
            'id',
            'name',
            'status',
            'timezone',
        ]);
        expect(webEvents().some(({ event }) => event.startsWith('attendance:device:modify'))).toBe(false);
    });
});

describe('device and web read routes', () => {
    it('lists every screensaver of the paired device and streams only its own files', async () => {
        const [device, other] = [await newDevice(), await newDevice()];
        const first = (await create(device.id, 'One', clip('one'))).json!.data.screensaver;
        const second = (await create(device.id, 'Two', clip('two'))).json!.data.screensaver;
        const foreign = (await create(other.id, 'Other', clip('other'))).json!.data.screensaver;
        const bearer = await pair(device.id);

        const list = await call('GET', `${base(device.id)}`, { bearer });
        expect(list.status).toBe(200);
        expect(list.json).toEqual({ success: true, data: { screensavers: [first, second] } });
        expect((await call('GET', `${base(device.id)}?page=1`, { bearer })).status).toBe(422);

        const shown = await call('GET', `${base(device.id)}/${first.data}/show`, { bearer });
        expect(shown.status).toBe(200);
        expect(shown.bytes!.toString()).toBe('one');
        expect((await call('GET', `${base(device.id)}/${foreign.data}/show`, { bearer })).status).toBe(404);
        expect((await call('GET', `${base(other.id)}/${foreign.data}/show`, { bearer })).status).toBe(401);
        expect((await call('GET', `${base(device.id)}`)).status).toBe(422);
    });

    it('serves the same list and files to a signed-in Attendance writer', async () => {
        const [device, other] = [await newDevice(), await newDevice()];
        const first = (await create(device.id, 'One', clip('one'))).json!.data.screensaver;
        const foreign = (await create(other.id, 'Other', clip('other'))).json!.data.screensaver;

        const list = await call('GET', base(device.id), { admin: true });
        expect(list.status).toBe(200);
        expect(list.json).toEqual({ success: true, data: { screensavers: [first] } });
        expect((await call('GET', `${base(device.id)}?page=1`, { admin: true })).status).toBe(422);
        expect((await call('GET', base(MISSING_ID), { admin: true })).status).toBe(404);

        const shown = await call('GET', `${base(device.id)}/${first.data}/show`, { admin: true });
        expect(shown.status).toBe(200);
        expect(shown.bytes!.toString()).toBe('one');
        expect((await call('GET', `${base(device.id)}/${foreign.data}/show`, { admin: true })).status).toBe(404);

        const reader = await createEmployee(scope, 'screensaver reader');
        await prisma.employeePermission.create({
            data: { employee_id: reader.id, name: 'ATTENDANCE', status: 'READ' },
        });
        const { access_token } = await generateTokens(reader);
        const readerHeaders = { ...adminHeaders, cookie: `access=${access_token}; csrf=screensaver-csrf` };
        const denied = await fetch(origin + base(device.id), { headers: readerHeaders });
        expect(denied.status).toBe(403);
        const anonymous = await fetch(origin + base(device.id), { headers: { certificate: APP_KEY } });
        expect(anonymous.status).toBe(401);
        const uncertified = await fetch(origin + base(device.id), {
            headers: { cookie: adminHeaders.cookie!, 'x-csrf-token': 'screensaver-csrf' },
        });
        expect(uncertified.status).toBe(422);
    });
});

describe('screensaver events', () => {
    it('sends create, modify and remove only to the device room', async () => {
        const [device, other] = [await newDevice(), await newDevice()];
        socketState.rooms.set(DEVICE_ROOM(device.id), new Set(['a']));
        socketState.rooms.set(DEVICE_ROOM(other.id), new Set(['b']));

        const created = (await create(device.id, 'Loop')).json!.data.screensaver;
        const renamed = (await modify(device.id, created.data, 'Renamed')).json!.data.screensaver;
        await remove(device.id, created.data);

        expect(socketState.emitted).toEqual([
            { rooms: DEVICE_ROOM(device.id), event: 'screensavers:create', payload: { screensaver: created } },
            { rooms: DEVICE_ROOM(device.id), event: 'screensavers:modify', payload: { screensaver: renamed } },
            { rooms: DEVICE_ROOM(device.id), event: 'screensavers:remove', payload: { id: created.id } },
        ]);
    });

    it('skips the device namespace when the device is not connected', async () => {
        const device = await newDevice();
        await create(device.id, 'Loop');
        expect(socketState.emitted).toEqual([]);
    });

    it('sends each change to the web with its device id', async () => {
        const device = await newDevice();
        const first = (await create(device.id, 'One')).json!.data.screensaver;
        const renamed = (await modify(device.id, first.data, 'Uno')).json!.data.screensaver;
        await remove(device.id, first.data);
        expect(webEvents()).toEqual([
            {
                event: 'attendance:device:screensavers:create',
                payload: { device_id: device.id, screensaver: first },
            },
            {
                event: 'attendance:device:screensavers:modify',
                payload: { device_id: device.id, screensaver: renamed },
            },
            { event: 'attendance:device:screensavers:remove', payload: { device_id: device.id, id: first.id } },
        ]);
    });
});

describe('screensaver cache', () => {
    it('populates the v1 list and item keys on read and drops them on every change', async () => {
        const device = await newDevice();
        const bearer = await pair(device.id);
        const listKey = DEVICE_SCREENSAVERS_LIST_KEY(device.id);
        expect(await redis.get(listKey)).toBeNull();
        expect((await call('GET', base(device.id), { bearer })).json!.data.screensavers).toEqual([]);
        expect(await redis.get(listKey)).not.toBeNull();

        const created = (await create(device.id, 'Loop')).json!.data.screensaver;
        expect(await redis.get(listKey)).toBeNull();
        expect(await cachedValue(DEVICE_SCREENSAVER_ITEM_KEY(created.id))).toEqual(created);
        expect((await call('GET', base(device.id), { admin: true })).json!.data.screensavers).toEqual([created]);
        expect(await redis.get(listKey)).not.toBeNull();

        await prisma.attendanceDeviceScreensaver.update({ where: { id: created.id }, data: { name: 'Direct' } });
        expect((await call('GET', base(device.id), { bearer })).json!.data.screensavers).toEqual([created]);
        await redis.del(listKey, DEVICE_SCREENSAVER_ITEM_KEY(created.id));
        const rebuilt = { ...created, name: 'Direct' };
        expect((await call('GET', base(device.id), { bearer })).json!.data.screensavers).toEqual([rebuilt]);

        const renamed = (await modify(device.id, created.data, 'Renamed')).json!.data.screensaver;
        expect(await redis.get(listKey)).toBeNull();
        expect(await cachedValue(DEVICE_SCREENSAVER_ITEM_KEY(created.id))).toEqual(renamed);

        await call('GET', base(device.id), { bearer });
        await remove(device.id, created.data);
        expect(await redis.get(listKey)).toBeNull();
        expect(await redis.get(DEVICE_SCREENSAVER_ITEM_KEY(created.id))).toBeNull();
        expect((await call('GET', base(device.id), { bearer })).json!.data.screensavers).toEqual([]);
    });
});

describe('device removal', () => {
    it('cascades the rows, drops their cache and queues the whole device folder', async () => {
        const device = await newDevice();
        const created = (await create(device.id, 'Loop')).json!.data.screensaver;
        await call('GET', base(device.id), { admin: true });
        const res = await call('DELETE', `/attendance/devices/${device.id}/remove`, { admin: true });
        expect(res.status).toBe(204);
        expect(await prisma.attendanceDeviceScreensaver.count({ where: { device_id: device.id } })).toBe(0);
        const job = await redis.hget(DELETION_JOBS, `attendance/${device.id}/`);
        expect(await redis.get(DEVICE_SCREENSAVERS_LIST_KEY(device.id))).toBeNull();
        expect(await redis.get(DEVICE_SCREENSAVER_ITEM_KEY(created.id))).toBeNull();
        expect(JSON.parse(job!)).toMatchObject({ prefix: true, expires_at: null });
    });
});
