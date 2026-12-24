import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import cookie from 'cookie';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { setup as setupSocket } from 'core/socket';
import { errorHandler } from 'middleware/error.middleware';
import { prisma } from 'config/database.config';
import attendance from 'modules/attendance/attendance.routes';
import checklists from 'modules/checklists/checklists.routes';
import { SYSTEM_DEVICE_ID } from 'modules/attendance/devices/devices.constants';
import { generateTokens } from 'util/token.util';
import { createEmployee, createScope } from '../fixtures';

const scope = createScope();
let server: Server;
let origin: string;
let io: ReturnType<typeof setupSocket>;

beforeAll(async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'write-only-submodules-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'write-only-submodules-refresh');
    const app = express();
    app.use((req, _res, next) => {
        req.cookies = req.headers.cookie ? cookie.parse(req.headers.cookie) : {};
        next();
    });
    app.use(express.json());
    app.use('/attendance', attendance);
    app.use('/checklists', checklists);
    app.use(errorHandler);
    server = app.listen(0, '127.0.0.1');
    io = setupSocket(server);
    await once(server, 'listening');
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    server.closeAllConnections();
    await io.close();
});

const signIn = async (status: 'READ' | 'WRITE') => {
    const employee = await createEmployee(scope, `submodule permissions ${status}`);
    await prisma.employeePermission.createMany({
        data: (['ATTENDANCE', 'CHECKLISTS'] as const).map((name) => ({ employee_id: employee.id, name, status })),
    });
    const { access_token } = await generateTokens({ id: employee.id });
    const csrf = 'write-only-submodules-csrf';
    const headers = { cookie: `access=${access_token}; csrf=${csrf}`, 'x-csrf-token': csrf };
    const request = (path: string, method = 'GET', body?: object) =>
        fetch(`${origin}${path}`, {
            method,
            headers: body ? { ...headers, 'content-type': 'application/json' } : headers,
            body: body ? JSON.stringify(body) : undefined,
        });
    return Object.assign(request, { employeeId: employee.id, headers });
};

it('blocks READ users from Devices and Delegated management routes', async () => {
    const request = await signIn('READ');
    for (const [path, method] of [
        ['/attendance/devices/list', 'GET'],
        ['/attendance/devices/search?q=gate', 'GET'],
        ['/attendance/devices/create', 'POST'],
        [`/attendance/devices/${SYSTEM_DEVICE_ID}/modify`, 'PUT'],
        [`/attendance/devices/${SYSTEM_DEVICE_ID}/remove`, 'DELETE'],
        [`/attendance/devices/${SYSTEM_DEVICE_ID}/code/generate`, 'POST'],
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
        status: 'ENABLED',
    });
});

it('keeps WRITE lists available and removes the device time endpoint', async () => {
    const request = await signIn('WRITE');
    for (const path of [
        '/attendance/devices/list',
        '/attendance/devices/list?order=DSC',
        '/attendance/devices/list?page=2&order=DSC',
        '/attendance/devices/search?q=gate',
        '/attendance/devices/search?q=gate&order=DSC',
        '/checklists/delegated/list',
        '/checklists/delegated/search?q=task',
    ]) {
        expect((await request(path)).status, path).toBe(200);
    }
    expect((await request('/attendance/devices/search?q=')).status).toBe(422);
    expect((await request('/attendance/devices/list?order=NAME')).status).toBe(422);
    expect((await request('/attendance/devices/list?page=0')).status).toBe(422);
    const search = await request('/attendance/devices/search?q=system');
    expect(await search.json()).toMatchObject({
        data: { devices: [], pagination: { current_page: 1, total_pages: 1, has_next: false } },
    });
    expect((await request(`/attendance/devices/${SYSTEM_DEVICE_ID}/time`)).status).toBe(404);
});

it('sends saved checklist remarks, completion and verification to both participants with server timestamps', async () => {
    const assigner = await signIn('WRITE');
    const doer = await signIn('READ');
    const outsider = await signIn('READ');
    const task = await prisma.checklistTask.create({
        data: {
            assigner_id: assigner.employeeId,
            doer_id: doer.employeeId,
            name: 'Socket regression task',
            planned_at: new Date('2026-12-10'),
        },
    });
    const connect = async (session: typeof assigner) => {
        const url = `${origin}/api/v1/ws/?EIO=4&transport=polling`;
        const poll = async (path: string, body?: string) => {
            const response = await fetch(path, {
                method: body === undefined ? 'GET' : 'POST',
                headers: { cookie: session.headers.cookie, 'content-type': 'text/plain' },
                body,
                signal: AbortSignal.timeout(3_000),
            });
            expect(response.status).toBe(200);
            return response.text();
        };
        const handshake = await poll(url);
        const { sid } = JSON.parse(handshake.slice(1)) as { sid: string };
        const path = `${url}&sid=${sid}`;
        await poll(path, '40');
        expect(await poll(path)).toMatch(/^40/);
        return async () => {
            const packet = (await poll(path)).split('\x1e').find((part) => part.startsWith('42'));
            return JSON.parse(packet!.slice(2)) as unknown[];
        };
    };
    const rooms = vi.spyOn(io, 'to');
    try {
        const sockets = await Promise.all([connect(assigner), connect(doer)]);
        const remarkPath = `/checklists/${task.id}/remarks`;
        expect((await outsider(remarkPath, 'PATCH', { remarks: 'unauthorized' })).status).toBe(403);
        expect((await doer(remarkPath, 'PATCH', { remarks: '   ' })).status).toBe(422);
        const remark = 'Check the delivery';
        expect((await doer(remarkPath, 'PATCH', { remarks: remark })).status).toBe(200);
        const expected = ['checklists:remarks', { id: task.id, remarks: remark }];
        expect(await Promise.all(sockets.map((read) => read()))).toEqual([expected, expected]);
        expect((await doer(`/checklists/${task.id}/complete`, 'PATCH')).status).toBe(200);
        const { completed_at } = await prisma.checklistTask.findUniqueOrThrow({ where: { id: task.id } });
        const completed = [
            'checklists:complete',
            { id: task.id, isSelf: false, completed_at: completed_at!.toISOString() },
        ];
        expect(await Promise.all(sockets.map((read) => read()))).toEqual([completed, completed]);

        expect((await assigner(`/checklists/delegated/${task.id}/verify`, 'PATCH')).status).toBe(200);
        const { verified_at } = await prisma.checklistTask.findUniqueOrThrow({ where: { id: task.id } });
        const verified = [
            'checklists:verify',
            { id: task.id, completed_at: completed_at!.toISOString(), verified_at: verified_at!.toISOString() },
        ];
        expect(await Promise.all(sockets.map((read) => read()))).toEqual([verified, verified]);
        expect(rooms).toHaveBeenCalledTimes(3);
        for (const [recipients] of rooms.mock.calls) {
            expect(new Set(recipients)).toEqual(new Set([`user:${doer.employeeId}`, `user:${assigner.employeeId}`]));
        }
    } finally {
        rooms.mockRestore();
        await prisma.checklistTask.delete({ where: { id: task.id } });
    }
});

it('updates recurring remarks by blueprint ID and broadcasts to the doer only', async () => {
    const doer = await signIn('READ');
    const outsider = await signIn('WRITE');
    const planned_at = new Date('2026-12-10');
    const rule = await prisma.checklistTaskRepeating.create({
        data: { doer_id: doer.employeeId, name: 'Recurring socket test', frequency: 'DAILY', starts_at: planned_at },
    });
    const task = await prisma.checklistTask.create({
        data: {
            doer_id: doer.employeeId,
            assigner_id: doer.employeeId,
            repeating_id: rule.id,
            name: rule.name,
            planned_at,
        },
    });
    const rooms = vi.spyOn(io, 'to');
    try {
        const path = `/checklists/repeating/${rule.id}/remarks`;
        expect((await outsider(path, 'PATCH', { remarks: 'Unauthorized' })).status).toBe(403);
        expect((await doer(path, 'PATCH', { remarks: '   ' })).status).toBe(422);
        expect((await doer(`/checklists/${task.id}/remarks`, 'PATCH', { remarks: 'Wrong route' })).status).toBe(409);
        expect(rooms).not.toHaveBeenCalled();

        const response = await doer(path, 'PATCH', { remarks: ' Shared remark ' });
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ data: { remarks: 'Shared remark' } });
        expect(rooms).toHaveBeenCalledExactlyOnceWith([`user:${doer.employeeId}`]);
        expect(await prisma.checklistTaskRepeating.findUniqueOrThrow({ where: { id: rule.id } })).toMatchObject({
            remarks: 'Shared remark',
        });
        expect(await prisma.checklistTask.findUniqueOrThrow({ where: { id: task.id } })).toMatchObject({
            remarks: null,
        });
    } finally {
        rooms.mockRestore();
        await prisma.checklistTask.delete({ where: { id: task.id } });
        await prisma.checklistTaskRepeating.delete({ where: { id: rule.id } });
    }
});

it('lists only populated blueprint frequencies and refreshes the cached groups after edits', async () => {
    const doer = await signIn('READ');
    const outsider = await signIn('READ');
    const starts_at = new Date('2026-12-10');
    const [daily, weekly] = await Promise.all(
        (['DAILY', 'WEEKLY'] as const).map((frequency) =>
            prisma.checklistTaskRepeating.create({
                data: { doer_id: doer.employeeId, name: `${frequency} blueprint`, frequency, starts_at },
            }),
        ),
    );
    const path = '/checklists/repeating/blueprint/list';
    const list = async (session = doer) => {
        const response = await session(path);
        expect(response.status).toBe(200);
        return (
            (await response.json()) as {
                data: Partial<Record<'DAILY' | 'WEEKLY', { id: string; frequency: string; remarks?: string }[]>>;
            }
        ).data;
    };

    try {
        expect(await list()).toEqual({
            DAILY: [expect.objectContaining({ id: daily!.id, frequency: 'DAILY' })],
            WEEKLY: [expect.objectContaining({ id: weekly!.id, frequency: 'WEEKLY' })],
        });
        expect(await list(outsider)).toEqual({});

        expect((await doer(`/checklists/repeating/${daily!.id}/remarks`, 'PATCH', { remarks: 'Updated' })).status).toBe(
            200,
        );
        expect((await list()).DAILY?.[0]?.remarks).toBe('Updated');

        expect((await doer(`/checklists/repeating/${weekly!.id}/discontinue`, 'DELETE')).status).toBe(204);
        expect((await doer(`/checklists/repeating/${weekly!.id}/discontinue`, 'DELETE')).status).toBe(204);
        expect(await list()).toEqual({ DAILY: [expect.objectContaining({ id: daily!.id })] });
    } finally {
        await prisma.checklistTaskRepeating.deleteMany({ where: { doer_id: doer.employeeId } });
    }
});

it('returns 409 for conflicting Checklist updates, 404 for a withdrawn task and 204 for a repeated withdraw', async () => {
    const assigner = await signIn('WRITE');
    const doer = await signIn('READ');
    const planned_at = new Date();
    planned_at.setUTCDate(planned_at.getUTCDate() + 1);
    const [delegated, withdrawn] = await Promise.all(
        ['Shared task', 'Withdrawn task'].map((name) =>
            prisma.checklistTask.create({
                data: { assigner_id: assigner.employeeId, doer_id: doer.employeeId, name, planned_at },
            }),
        ),
    );
    const taskPath = `/checklists/${delegated!.id}`;
    const delegatedPath = `/checklists/delegated/${delegated!.id}`;
    const withdrawPath = `/checklists/${withdrawn!.id}/withdraw`;
    try {
        expect((await doer(`${taskPath}/complete`, 'PATCH')).status).toBe(200);
        const completed = await doer(`${taskPath}/complete`, 'PATCH');
        expect(completed.status).toBe(409);
        expect(await completed.json()).toMatchObject({
            message: 'Task is already completed.',
            data: { id: delegated!.id, completed_at: expect.any(String) },
        });
        expect((await assigner(`${delegatedPath}/revision`, 'PATCH')).status).toBe(200);
        expect((await assigner(`${delegatedPath}/revision`, 'PATCH')).status).toBe(409);

        expect((await assigner(`${delegatedPath}/verify`, 'PATCH')).status).toBe(200);
        expect((await assigner(`${delegatedPath}/verify`, 'PATCH')).status).toBe(409);
        expect((await assigner(`${taskPath}/withdraw`, 'DELETE')).status).toBe(409);

        expect((await doer(withdrawPath, 'DELETE')).status).toBe(403);
        expect((await assigner(withdrawPath, 'DELETE')).status).toBe(204);
        const duplicate = await assigner(withdrawPath, 'DELETE');
        expect(duplicate.status).toBe(204);
        expect(await duplicate.text()).toBe('');
        expect((await doer(`/checklists/${withdrawn!.id}/complete`, 'PATCH')).status).toBe(404);
        expect((await assigner(`/checklists/${withdrawn!.id}/remarks`, 'PATCH', { remarks: 'Removed' })).status).toBe(
            404,
        );
    } finally {
        await prisma.checklistTask.deleteMany({ where: { id: { in: [delegated!.id, withdrawn!.id] } } });
    }
});
