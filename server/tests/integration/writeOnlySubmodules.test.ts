import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { prisma } from 'config/database.config';
import attendance from 'modules/attendance/attendance.routes';
import checklists from 'modules/checklists/checklists.routes';
import { SYSTEM_DEVICE_ID } from 'modules/attendance/devices/devices.constants';
import { generateTokens } from 'util/token.util';
import { createEmployee, createScope } from '../fixtures';

const scope = createScope();
let server: Server;
let origin: string;

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'write-only-submodules-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'write-only-submodules-refresh');
    const app = express();
    app.use((req, _res, next) => {
        req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
        next();
    });
    app.use('/attendance', attendance);
    app.use('/checklists', checklists);
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
});

const signIn = async (status: 'READ' | 'WRITE') => {
    const employee = await createEmployee(scope, `submodule permissions ${status}`);
    await prisma.employeePermission.createMany({
        data: (['ATTENDANCE', 'CHECKLISTS'] as const).map((name) => ({ employee_id: employee.id, name, status })),
    });
    const { access_token } = await generateTokens('write-only-submodules', { id: employee.id });
    const csrf = 'write-only-submodules-csrf';
    return (path: string, method = 'GET') =>
        fetch(`${origin}${path}`, {
            method,
            headers: { cookie: `access=${access_token}; csrf=${csrf}`, 'x-csrf-token': csrf },
        });
};

it('blocks READ users from Devices and Delegated management routes', async () => {
    const request = await signIn('READ');
    for (const [path, method] of [
        ['/attendance/devices/list', 'GET'],
        ['/attendance/devices/create', 'POST'],
        [`/attendance/devices/${SYSTEM_DEVICE_ID}/modify`, 'PUT'],
        [`/attendance/devices/${SYSTEM_DEVICE_ID}/remove`, 'DELETE'],
        ['/checklists/delegated/list', 'GET'],
        ['/checklists/delegated/search?q=task', 'GET'],
        [`/checklists/delegated/${SYSTEM_DEVICE_ID}/verify`, 'PATCH'],
        [`/checklists/delegated/${SYSTEM_DEVICE_ID}/revision`, 'PATCH'],
    ] as const) {
        expect((await request(path, method)).status, `${method} ${path}`).toBe(403);
    }

    const options = await request('/attendance/records/device-options');
    expect(options.status).toBe(200);
    const body = (await options.json()) as { data: unknown[] };
    expect(body.data).toContainEqual({
        id: SYSTEM_DEVICE_ID,
        name: 'System',
        timezone: expect.any(String),
    });
});

it('keeps WRITE lists and fingerprint clock time available', async () => {
    const request = await signIn('WRITE');
    for (const path of [
        '/attendance/devices/list',
        '/checklists/delegated/list',
        '/checklists/delegated/search?q=task',
    ]) {
        expect((await request(path)).status, path).toBe(200);
    }
    expect((await fetch(`${origin}/attendance/devices/${SYSTEM_DEVICE_ID}/time`)).status).toBe(200);
});
