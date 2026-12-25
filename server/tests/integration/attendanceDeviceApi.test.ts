import fs from 'fs';
import path from 'path';
import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import app from 'core/app';
import { redis } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { listEmployees } from 'modules/employees/employees.service';
import { EMPLOYEES_LIST_PATTERN } from 'modules/employees/employees.constants';
import { dropCachedPattern } from 'util/cacheBuild.util';
import { APP_KEY, DEVICE_MAX } from 'config/env.config';
import { putStoredFile } from 'util/file.util';
import { generateTokens, verifyAccess, verifyRefresh } from 'util/token.util';
import {
    DEVICE_ITEM_KEY,
    DEVICE_ORDERS,
    DEVICE_PAIR_KEY,
    DEVICE_REFRESH_TOKEN_KEY,
    DEVICE_ROOM,
    DEVICES_LIST_KEY,
    SYSTEM_DEVICE_ID,
} from 'modules/attendance/devices/devices.constants';
import { registerDevice } from 'modules/attendance/devices/devices.service';
import { verifyDeviceSocket } from 'modules/attendance/devices/devices.socket';
import {
    emitDeviceEmployee,
    emitDeviceEmployeeRemoval,
    pickDeviceListEmployee,
} from 'modules/attendance/devices/devices.employees';
import { ATTENDANCE_RECORDS_LIST_KEY } from 'modules/attendance/records/records.constants';
import { resolveEmployeeFile } from 'modules/employees/employees.storage';
import { deactivate } from 'modules/employees/employees.controller';
import { createEmployee, createScope } from '../fixtures';

type FakeSocket = { data: { device: { pairingId: string } }; disconnect: ReturnType<typeof vi.fn> };

const socketState = vi.hoisted(() => ({
    sockets: new Map<string, FakeSocket[]>(),
    rooms: new Map<string, Set<string>>(),
    emitted: [] as { rooms: string | string[]; event: string; payload: unknown }[],
}));

vi.mock('core/socket', async (importOriginal) => {
    const original = await importOriginal<typeof import('core/socket')>();
    const namespace = {
        adapter: { rooms: socketState.rooms },
        in: (room: string) => ({ fetchSockets: async () => socketState.sockets.get(room) ?? [] }),
        to: (rooms: string | string[]) => ({
            emit: (event: string, payload: unknown) => socketState.emitted.push({ rooms, event, payload }),
        }),
    };
    return { ...original, getDeviceNamespace: () => namespace };
});

const emitToAll = vi.hoisted(() => vi.fn());
vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll,
}));

vi.mock('middleware/limited.middleware', () => ({
    limited: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('middleware/activity.middleware', () => ({
    trackActivity: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

let server: Server;
let origin: string;
const scope = createScope();
const deviceIds: string[] = [];
const photoDirs: string[] = [];
let adminHeaders: Record<string, string>;

beforeAll(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`;
    const admin = await createEmployee(scope, 'device admin');
    await prisma.employeePermission.create({
        data: { employee_id: admin.id, name: 'ATTENDANCE', status: 'WRITE' },
    });
    const { access_token } = await generateTokens(admin);
    adminHeaders = {
        certificate: APP_KEY,
        cookie: `access=${access_token}; csrf=device-api-csrf`,
        'x-csrf-token': 'device-api-csrf',
    };
});

afterEach(() => {
    emitToAll.mockClear();
    socketState.sockets.clear();
    socketState.rooms.clear();
    socketState.emitted.length = 0;
});

afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    await prisma.attendance.deleteMany({
        where: { OR: [{ device_id: { in: deviceIds } }, { employee_id: { in: scope.employeeIds } }] },
    });
    await prisma.attendanceDevice.deleteMany({ where: { id: { in: deviceIds } } });
    if (deviceIds.length) {
        await redis.del(
            ...deviceIds.flatMap((id) => [DEVICE_ITEM_KEY(id), DEVICE_PAIR_KEY(id), DEVICE_REFRESH_TOKEN_KEY(id)]),
        );
    }
    await redis.del(...DEVICE_ORDERS.map(DEVICES_LIST_KEY));
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeeRecord.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    await Promise.all(photoDirs.map((dir) => fs.promises.rm(dir, { recursive: true, force: true })));
});

interface CallOptions {
    bearer?: string;
    body?: unknown;
    admin?: boolean;
    certified?: boolean;
}

const call = async (method: string, route: string, { bearer, body, admin, certified }: CallOptions = {}) => {
    const res = await fetch(origin + route, {
        method,
        headers: {
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
            ...(admin ? adminHeaders : {}),
            ...(certified ? { certificate: APP_KEY } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const type = res.headers.get('content-type') ?? '';
    return {
        status: res.status,
        type,
        json: type.includes('json') ? ((await res.json()) as Record<string, any>) : null,
        bytes: type.includes('json') ? null : Buffer.from(await res.arrayBuffer()),
    };
};

const newDevice = async (timezone = 'Asia/Kolkata') => {
    const device = await registerDevice({ name: `Test api device ${deviceIds.length}`, timezone, status: 'ENABLED' });
    deviceIds.push(device.id);
    return device;
};

const pairCode = async (id: string) =>
    (await call('POST', `/attendance/devices/${id}/code/generate`, { admin: true })).json!;

const pair = async (id: string) => {
    const { data } = await pairCode(id);
    const res = await call('POST', `/attendance/devices/${id}/code/verify`, { body: { code: data.code } });
    expect(res.status).toBe(200);
    return res.json!.auth as { access_token: string; refresh_token: string };
};

const employeesOf = (id: string, bearer: string) => call('GET', `/attendance/devices/${id}/employees`, { bearer });

const MISSING_ID = 'cmissingdevice00000000000';

describe('pairing codes', () => {
    it('creates a 64-character code with a five-minute expiry and replaces the previous one', async () => {
        const device = await newDevice();
        const before = Math.floor(Date.now() / 1000);
        const first = await call('POST', `/attendance/devices/${device.id}/code/generate`, { admin: true });
        expect(first.status).toBe(201);
        expect(first.json).toEqual({
            success: true,
            message: 'Pairing code created.',
            data: { code: expect.stringMatching(/^[0-9a-f]{64}$/), expires_at: expect.any(Number) },
        });
        expect(first.json!.data.expires_at - before).toBeGreaterThanOrEqual(299);
        expect(first.json!.data.expires_at - before).toBeLessThanOrEqual(301);
        const ttl = await redis.ttl(DEVICE_PAIR_KEY(device.id));
        expect(ttl).toBeGreaterThan(300);
        const stored = JSON.parse((await redis.get(DEVICE_PAIR_KEY(device.id)))!);
        expect(stored).toEqual({
            hash: expect.stringMatching(/^[0-9a-f]{64}$/),
            expires_at: first.json!.data.expires_at,
        });
        expect(JSON.stringify(stored)).not.toContain(first.json!.data.code);

        const second = await pairCode(device.id);
        expect(second.data.code).not.toBe(first.json!.data.code);
        const old = await call('POST', `/attendance/devices/${device.id}/code/verify`, {
            body: { code: first.json!.data.code },
        });
        expect(old.status).toBe(401);
        expect(old.json).toEqual({ success: false, message: 'Pairing code is invalid.' });
        const fresh = await call('POST', `/attendance/devices/${device.id}/code/verify`, {
            body: { code: second.data.code },
        });
        expect(fresh.status).toBe(200);
    });

    it('answers missing and system devices and needs a signed-in writer', async () => {
        const missing = await call('POST', `/attendance/devices/${MISSING_ID}/code/generate`, { admin: true });
        expect(missing.status).toBe(404);
        expect(missing.json!.message).toBe('Device no longer exists.');
        const system = await call('POST', `/attendance/devices/${SYSTEM_DEVICE_ID}/code/generate`, { admin: true });
        expect(system.status).toBe(409);
        expect(system.json!.message).toBe('Cannot pair system device.');
        const device = await newDevice();
        expect((await call('POST', `/attendance/devices/${device.id}/code/generate`, { certified: true })).status).toBe(
            403,
        );
        expect((await call('POST', `/attendance/devices/${device.id}/code/generate`)).status).toBe(422);
    });
});

describe('device tokens', () => {
    it('pairs once with a valid code and returns device tokens', async () => {
        const device = await newDevice();
        const { data } = await pairCode(device.id);
        const res = await call('POST', `/attendance/devices/${device.id}/code/verify`, { body: { code: data.code } });
        expect(res.json).toEqual({
            success: true,
            message: 'Device paired successfully.',
            auth: { access_token: expect.any(String), refresh_token: expect.any(String) },
            data: { device: { id: device.id, name: device.name, timezone: device.timezone } },
        });
        expect(await redis.get(DEVICE_REFRESH_TOKEN_KEY(device.id))).toBe(res.json!.auth.refresh_token);
        expect(await redis.get(DEVICE_PAIR_KEY(device.id))).toBeNull();

        const again = await call('POST', `/attendance/devices/${device.id}/code/verify`, {
            body: { code: data.code },
        });
        expect(again.status).toBe(401);
        expect(again.json!.message).toBe('Pairing code is invalid.');
    });

    it('lets only one of two parallel requests use a code', async () => {
        const device = await newDevice();
        const { data } = await pairCode(device.id);
        const results = await Promise.all(
            [1, 2].map(() =>
                call('POST', `/attendance/devices/${device.id}/code/verify`, { body: { code: data.code } }),
            ),
        );
        expect(results.map(({ status }) => status).sort()).toEqual([200, 401]);
    });

    it('tells invalid, expired, missing and system pairing apart', async () => {
        const device = await newDevice();
        const { data } = await pairCode(device.id);
        const wrong = await call('POST', `/attendance/devices/${device.id}/code/verify`, {
            body: { code: 'f'.repeat(64) },
        });
        expect(wrong.status).toBe(401);
        expect(wrong.json).toEqual({ success: false, message: 'Pairing code is invalid.' });

        const key = DEVICE_PAIR_KEY(device.id);
        const stored = JSON.parse((await redis.get(key))!);
        await redis.set(key, JSON.stringify({ ...stored, expires_at: Math.floor(Date.now() / 1000) - 1 }), 'EX', 300);
        const expired = await call('POST', `/attendance/devices/${device.id}/code/verify`, {
            body: { code: data.code },
        });
        expect(expired.status).toBe(401);
        expect(expired.json).toEqual({ success: false, message: 'Pairing code has expired.', data: { expired: true } });

        const missing = await call('POST', `/attendance/devices/${MISSING_ID}/code/verify`, { body: { code: 'x' } });
        expect(missing.status).toBe(404);
        expect(missing.json!.message).toBe('Device no longer exists.');
        const system = await call('POST', `/attendance/devices/${SYSTEM_DEVICE_ID}/code/verify`, {
            body: { code: 'x' },
        });
        expect(system.status).toBe(409);
        expect((await call('POST', `/attendance/devices/${device.id}/code/verify`, { body: {} })).status).toBe(422);
    });

    it('refreshes the login token and rejects every other token kind', async () => {
        const device = await newDevice();
        const auth = await pair(device.id);
        const refreshed = await call('POST', `/attendance/devices/${device.id}/token/refresh`, {
            bearer: auth.refresh_token,
        });
        expect(refreshed.status).toBe(200);
        expect(refreshed.json).toEqual({
            success: true,
            message: 'Token refreshed successfully.',
            auth: { access_token: expect.any(String) },
            data: { device: { id: device.id, name: device.name, timezone: device.timezone } },
        });
        expect((await employeesOf(device.id, refreshed.json!.auth.access_token)).status).toBe(200);

        const missing = await call('POST', `/attendance/devices/${device.id}/token/refresh`);
        expect(missing.status).toBe(401);
        expect(missing.json!.message).toBe('Authentication is required here.');
        const accessAsRefresh = await call('POST', `/attendance/devices/${device.id}/token/refresh`, {
            bearer: auth.access_token,
        });
        expect(accessAsRefresh.status).toBe(401);
        expect(accessAsRefresh.json!.message).toBe('This token is invalid.');

        const other = await newDevice();
        const otherAuth = await pair(other.id);
        const crossed = await call('POST', `/attendance/devices/${device.id}/token/refresh`, {
            bearer: otherAuth.refresh_token,
        });
        expect(crossed.status).toBe(401);

        await pair(device.id);
        const revoked = await call('POST', `/attendance/devices/${device.id}/token/refresh`, {
            bearer: auth.refresh_token,
        });
        expect(revoked.status).toBe(401);
        expect(revoked.json!.message).toBe('Refresh token has been revoked.');
    });

    it('keeps device and user tokens apart', async () => {
        const device = await newDevice();
        const auth = await pair(device.id);
        await expect(verifyAccess(auth.access_token)).rejects.toMatchObject({ code: 401 });
        await expect(verifyRefresh(auth.refresh_token)).rejects.toMatchObject({ code: 401 });

        const userTokens = await generateTokens({ id: scope.employeeIds[0]! });
        const asDevice = await employeesOf(device.id, userTokens.access_token);
        expect(asDevice.status).toBe(401);
        expect(asDevice.json!.message).toBe('This token is invalid.');

        const asUser = await fetch(`${origin}/attendance/devices/list`, {
            headers: { certificate: APP_KEY, cookie: `access=${auth.access_token}` },
        });
        expect(asUser.status).toBe(401);
    });
});

describe('device login guard', () => {
    it('rejects another device, replaced pairings and removed devices', async () => {
        const device = await newDevice();
        const other = await newDevice();
        const first = await pair(device.id);
        const otherAuth = await pair(other.id);

        const crossed = await employeesOf(device.id, otherAuth.access_token);
        expect(crossed.status).toBe(401);

        const oldSocket = { data: { device: { pairingId: 'old' } }, disconnect: vi.fn() };
        socketState.sockets.set(DEVICE_ROOM(device.id), [oldSocket]);
        const second = await pair(device.id);
        expect(oldSocket.disconnect).toHaveBeenCalledWith(true);
        const replaced = await employeesOf(device.id, first.access_token);
        expect(replaced.status).toBe(401);
        expect(replaced.json!.message).toBe('Token has been revoked.');
        expect((await employeesOf(device.id, second.access_token)).status).toBe(200);

        const liveSocket = { data: { device: { pairingId: 'current' } }, disconnect: vi.fn() };
        socketState.sockets.set(DEVICE_ROOM(device.id), [liveSocket]);
        await pairCode(device.id);
        const removed = await call('DELETE', `/attendance/devices/${device.id}/remove`, { admin: true });
        expect(removed.status).toBe(204);
        expect(liveSocket.disconnect).toHaveBeenCalledWith(true);
        expect(await redis.get(DEVICE_REFRESH_TOKEN_KEY(device.id))).toBeNull();
        expect(await redis.get(DEVICE_PAIR_KEY(device.id))).toBeNull();
        const gone = await employeesOf(device.id, second.access_token);
        expect(gone.status).toBe(401);
        const refreshGone = await call('POST', `/attendance/devices/${device.id}/token/refresh`, {
            bearer: second.refresh_token,
        });
        expect(refreshGone.status).toBe(401);
    });

    it('verifies socket logins the same way', async () => {
        const device = await newDevice();
        const auth = await pair(device.id);
        const decoded = JSON.parse(Buffer.from(auth.access_token.split('.')[1]!, 'base64url').toString());
        await expect(verifyDeviceSocket(auth.access_token, device.id)).resolves.toEqual({
            deviceId: device.id,
            pairingId: decoded.sid,
            room: `attendance:device:${device.id}`,
            device: expect.objectContaining({ id: device.id, status: 'ENABLED' }),
        });
        await expect(verifyDeviceSocket(null, device.id)).rejects.toMatchObject({ code: 401 });
        await expect(verifyDeviceSocket(auth.refresh_token, device.id)).rejects.toMatchObject({ code: 401 });
        const other = await newDevice();
        await expect(verifyDeviceSocket(auth.access_token, other.id)).rejects.toMatchObject({ code: 401 });
        await pair(device.id);
        await expect(verifyDeviceSocket(auth.access_token, device.id)).rejects.toMatchObject({
            message: 'Token has been revoked.',
        });
    });
});

const PHOTO_NAME = '12345678901231700000000000.webp';

const addPhoto = async (employeeId: string, name = PHOTO_NAME) => {
    await prisma.employeeRecord.createMany({
        data: ['Avatar', 'Photo'].map((recordName) => ({
            employee_id: employeeId,
            type: 'PHOTO' as const,
            name: recordName,
            data: name,
        })),
    });
    const file = resolveEmployeeFile(employeeId, 'photo', name);
    await putStoredFile(file, Buffer.from(`photo of ${employeeId}`));
    photoDirs.push(path.dirname(path.dirname(file.path)));
};

describe('device employees', () => {
    it('returns the employee list shape page by page and serves their photos', async () => {
        const device = await newDevice();
        const auth = await pair(device.id);
        const withPhoto = await createEmployee(scope, 'device photo');
        const withoutPhoto = await createEmployee(scope, 'device plain');
        const inactive = await createEmployee(scope, 'device inactive');
        await prisma.employee.update({ where: { id: inactive.id }, data: { deleted_at: new Date() } });
        await addPhoto(withPhoto.id);

        await dropCachedPattern(EMPLOYEES_LIST_PATTERN);
        const rows: Record<string, unknown>[] = [];
        for (let page = 1; ; page++) {
            const res = await call('GET', `/attendance/devices/${device.id}/employees?page=${page}`, {
                bearer: auth.access_token,
            });
            expect(res.status).toBe(200);
            const data = res.json!.data as { employees: Record<string, unknown>[]; pagination: { has_next: boolean } };
            const expected = await listEmployees(page);
            expect(data).toEqual(
                JSON.parse(
                    JSON.stringify({
                        employees: expected.employees.map(pickDeviceListEmployee),
                        pagination: expected.pagination,
                    }),
                ),
            );
            data.employees.forEach((row) =>
                expect(
                    Object.keys(row).every((key) =>
                        [
                            'id',
                            'name',
                            'designation',
                            'photo',
                            'gender',
                            'birth_date',
                            'deleted_at',
                            'created_at',
                            'updated_at',
                        ].includes(key),
                    ),
                ).toBe(true),
            );
            rows.push(...data.employees);
            if (!data.pagination.has_next) break;
        }
        const byId = new Map(rows.map((row) => [row.id, row]));
        expect(byId.get(inactive.id)).toMatchObject({ deleted_at: expect.any(String) });
        expect(byId.get(withoutPhoto.id)).toMatchObject({ name: withoutPhoto.name, deleted_at: null });
        expect(byId.get(withoutPhoto.id)).not.toHaveProperty('photo');
        expect(byId.get(withPhoto.id)).toMatchObject({ name: withPhoto.name, photo: PHOTO_NAME });
        const photoPath = `/attendance/devices/${device.id}/employees/${withPhoto.id}/photo?v=${PHOTO_NAME}`;

        const photo = await call('GET', photoPath, { bearer: auth.access_token });
        expect(photo.status).toBe(200);
        expect(photo.type).toContain('image/webp');
        expect(photo.bytes!.toString()).toBe(`photo of ${withPhoto.id}`);

        const noPhoto = await call('GET', `/attendance/devices/${device.id}/employees/${withoutPhoto.id}/photo`, {
            bearer: auth.access_token,
        });
        expect(noPhoto.status).toBe(404);
        expect(noPhoto.json!.message).toBe('Photo no longer exists.');
        const gone = await call('GET', `/attendance/devices/${device.id}/employees/${inactive.id}/photo`, {
            bearer: auth.access_token,
        });
        expect(gone.status).toBe(404);
        expect(gone.json!.message).toBe('Employee no longer exists.');
        const outOfRange = await call('GET', `/attendance/devices/${device.id}/employees?page=0`, {
            bearer: auth.access_token,
        });
        expect(outOfRange.status).toBe(422);
        const anonymous = await call('GET', photoPath);
        expect(anonymous.status).toBe(401);
    });

    it('sends employee changes to every connected device room in the slim shape', async () => {
        const [first, second] = [await newDevice(), await newDevice()];
        socketState.rooms.set(DEVICE_ROOM(first.id), new Set(['a']));
        socketState.rooms.set(DEVICE_ROOM(second.id), new Set(['b']));
        socketState.rooms.set('user:someone', new Set(['c']));
        const employee = await createEmployee(scope, 'device socket');
        await addPhoto(employee.id);

        await emitDeviceEmployee('employees:modify', employee.id);
        expect(socketState.emitted).toEqual([
            {
                rooms: DEVICE_ROOM(first.id),
                event: 'employees:modify',
                payload: {
                    employee: {
                        id: employee.id,
                        name: employee.name,
                        designation: 'Tester',
                        gender: 'OTHER',
                        birth_date: null,
                        deleted_at: null,
                        photo: `/attendance/devices/${first.id}/employees/${employee.id}/photo?v=${PHOTO_NAME}`,
                        created_at: expect.any(Date),
                        updated_at: expect.any(Date),
                    },
                },
            },
            expect.objectContaining({
                rooms: DEVICE_ROOM(second.id),
                payload: {
                    employee: expect.objectContaining({
                        photo: `/attendance/devices/${second.id}/employees/${employee.id}/photo?v=${PHOTO_NAME}`,
                    }),
                },
            }),
        ]);

        socketState.emitted.length = 0;
        await emitDeviceEmployeeRemoval(employee.id);
        expect(socketState.emitted).toEqual([
            {
                rooms: [DEVICE_ROOM(first.id), DEVICE_ROOM(second.id)],
                event: 'employees:deactivate',
                payload: { id: employee.id, deleted_at: null },
            },
        ]);

        socketState.emitted.length = 0;
        const res = { status: vi.fn(), end: vi.fn(), json: vi.fn() };
        res.status.mockReturnValue(res);
        await deactivate({ params: { employee_id: employee.id } } as unknown as Request, res as unknown as Response);
        expect(res.status).toHaveBeenCalledWith(204);
        expect(socketState.emitted).toEqual([
            expect.objectContaining({
                event: 'employees:deactivate',
                payload: { id: employee.id, deleted_at: expect.any(Date) },
            }),
        ]);
    });
});

const punch = (employeeId: string, checkedAt: string, status: 'IN' | 'OUT' = 'IN') => ({
    employee_id: employeeId,
    status,
    checked_at: checkedAt,
});

const ROW_SELECT = { status: true, checked_at: true } as const;

describe('device punches', () => {
    it('stores the sent status in UTC, skips unknown or deactivated employees and returns no data', async () => {
        const device = await newDevice('Asia/Kolkata');
        const auth = await pair(device.id);
        const employee = await createEmployee(scope, 'device punches');
        const inactive = await createEmployee(scope, 'device punch inactive');
        await prisma.employee.update({ where: { id: inactive.id }, data: { deleted_at: new Date() } });
        const cacheKey = ATTENDANCE_RECORDS_LIST_KEY(employee.id, '2031-03-01', '2031-03-01');
        await redis.set(cacheKey, 'cached', 'EX', 60);

        const morning = punch(employee.id, '2031-03-01T09:00:00', 'IN');
        const evening = punch(employee.id, '2031-03-01T18:30:00', 'OUT');
        const missing = punch('cmissingemployee000000000', '2031-03-01T09:00:00');
        const deactivated = punch(inactive.id, '2031-03-01T09:00:00');
        const first = await call('POST', `/attendance/devices/${device.id}/records/create`, {
            bearer: auth.access_token,
            body: [evening, missing, morning, deactivated],
        });
        expect(first.status).toBe(200);
        expect(first.json).toEqual({ success: true, message: 'Punches recorded.' });
        const rowsOf = () =>
            prisma.attendance.findMany({
                where: { employee_id: employee.id, device_id: device.id },
                orderBy: [{ checked_at: 'asc' }, { status: 'asc' }],
                select: ROW_SELECT,
            });
        expect(await rowsOf()).toEqual([
            { status: 'IN', checked_at: new Date('2031-03-01T03:30:00.000Z') },
            { status: 'OUT', checked_at: new Date('2031-03-01T13:00:00.000Z') },
        ]);
        expect(await redis.get(cacheKey)).toBeNull();
        expect(emitToAll).toHaveBeenCalledTimes(2);
        expect(emitToAll).toHaveBeenCalledWith('attendance:records:create', {
            record: expect.objectContaining({ employee_id: employee.id, device_id: device.id, status: 'IN' }),
        });

        emitToAll.mockClear();
        const resent = await call('POST', `/attendance/devices/${device.id}/records/create`, {
            bearer: auth.access_token,
            body: [evening, missing, morning, deactivated],
        });
        expect(resent.json).toEqual(first.json);
        expect(emitToAll).not.toHaveBeenCalled();
        expect(await rowsOf()).toHaveLength(2);

        const later = punch(employee.id, '2031-03-02T09:15:00', 'OUT');
        const laterIn = punch(employee.id, '2031-03-02T09:15:00', 'IN');
        const repeat = await call('POST', `/attendance/devices/${device.id}/records/create`, {
            bearer: auth.access_token,
            body: [morning, later, later, laterIn],
        });
        expect(repeat.json).toEqual({ success: true, message: 'Punches recorded.' });
        expect(emitToAll).toHaveBeenCalledTimes(2);
        expect(await rowsOf()).toEqual([
            { status: 'IN', checked_at: new Date('2031-03-01T03:30:00.000Z') },
            { status: 'OUT', checked_at: new Date('2031-03-01T13:00:00.000Z') },
            { status: 'IN', checked_at: new Date('2031-03-02T03:45:00.000Z') },
            { status: 'OUT', checked_at: new Date('2031-03-02T03:45:00.000Z') },
        ]);
    });

    it('keeps exactly one row per punch when the same batch arrives twice at once', async () => {
        const device = await newDevice('Asia/Kolkata');
        const auth = await pair(device.id);
        const employee = await createEmployee(scope, 'device punch race');
        const batch = [
            punch(employee.id, '2031-04-01T09:00:00', 'IN'),
            punch(employee.id, '2031-04-01T13:00:00', 'OUT'),
            punch(employee.id, '2031-04-01T14:00:00', 'IN'),
            punch(employee.id, '2031-04-01T18:00:00', 'OUT'),
        ];
        const results = await Promise.all(
            [1, 2].map(() =>
                call('POST', `/attendance/devices/${device.id}/records/create`, {
                    bearer: auth.access_token,
                    body: batch,
                }),
            ),
        );
        results.forEach((res) => {
            expect(res.status).toBe(200);
            expect(res.json).toEqual({ success: true, message: 'Punches recorded.' });
        });
        expect(await prisma.attendance.count({ where: { employee_id: employee.id, device_id: device.id } })).toBe(4);
        expect(emitToAll).toHaveBeenCalledTimes(4);
    });

    it('has the unique key on device, employee, status and time', async () => {
        const indexes = await prisma.$queryRaw<{ indexdef: string }[]>`
            SELECT indexdef FROM pg_indexes
            WHERE tablename = 'Attendance' AND indexname = 'Attendance_device_id_employee_id_status_checked_at_key'
        `;
        expect(indexes).toHaveLength(1);
        expect(indexes[0]!.indexdef).toContain('UNIQUE');
        expect(indexes[0]!.indexdef).toContain('(device_id, employee_id, status, checked_at)');
    });

    it('converts with each device time zone and validates the batch', async () => {
        const device = await newDevice('America/New_York');
        const auth = await pair(device.id);
        const employee = await createEmployee(scope, 'device zone');
        const entry = punch(employee.id, '2031-07-01T09:00:00');
        await call('POST', `/attendance/devices/${device.id}/records/create`, {
            bearer: auth.access_token,
            body: [entry],
        });
        expect(
            await prisma.attendance.findMany({
                where: { employee_id: employee.id, device_id: device.id },
                select: { checked_at: true },
            }),
        ).toEqual([{ checked_at: new Date('2031-07-01T13:00:00.000Z') }]);

        const send = (body: unknown) =>
            call('POST', `/attendance/devices/${device.id}/records/create`, { bearer: auth.access_token, body });
        expect((await send([{ ...punch(employee.id, '2031-07-01T10:00:00'), status: 'LATE' }])).status).toBe(422);
        expect((await send([{ ...punch(employee.id, '2031-07-01T10:00:00'), status: undefined }])).status).toBe(422);
        expect((await send([punch(employee.id, '2031-07-01T10:00:00Z')])).status).toBe(422);
        expect((await send([punch('not-a-cuid', '2031-07-01T10:00:00')])).status).toBe(422);
        expect((await send([])).status).toBe(422);
        const tooMany = Array.from({ length: 101 }, () => punch(employee.id, '2031-07-01T10:00:00'));
        expect((await send(tooMany)).status).toBe(422);
        expect((await call('POST', `/attendance/devices/${device.id}/records/create`, { body: [entry] })).status).toBe(
            401,
        );
    });

    it('no longer serves the open records route', async () => {
        const res = await call('POST', '/attendance/records/create', {
            admin: true,
            body: { employee_id: MISSING_ID, device_id: MISSING_ID, status: 'IN', checked_at: '2031-01-01T09:00:00' },
        });
        expect(res.status).toBe(404);
        expect(res.json!.message).toBe('Route could not be found.');
    });
});

describe('device limit', () => {
    it('refuses one device past the limit', async () => {
        const existing = await prisma.attendanceDevice.count({ where: { id: { not: SYSTEM_DEVICE_ID } } });
        const filled = await prisma.attendanceDevice.createManyAndReturn({
            data: Array.from({ length: DEVICE_MAX - existing }, (_, index) => ({
                name: `Test api limit ${index}`,
                timezone: 'UTC',
                status: 'ENABLED' as const,
            })),
            select: { id: true },
        });
        deviceIds.push(...filled.map(({ id }) => id));
        const refused = await call('POST', '/attendance/devices/create', {
            admin: true,
            body: { name: 'Test api one too many', timezone: 'UTC', status: 'ENABLED' },
        });
        expect(refused.status).toBe(409);
        expect(refused.json!.message).toBe('Device limit reached.');
    });
});
