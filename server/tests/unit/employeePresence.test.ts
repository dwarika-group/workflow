import { EventEmitter, once } from 'node:events';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    findMany: vi.fn(),
    updateEmployee: vi.fn(),
    createActivity: vi.fn<() => Promise<{ created_at: Date }>>(),
    emitToAll: vi.fn(),
    emitToUser: vi.fn(),
    cachedGet: vi.fn(),
    cacheAsideList: vi.fn(),
    cacheDel: vi.fn(),
    dropByPattern: vi.fn(),
    logError: vi.fn(),
    invalidateUser: vi.fn(),
    getCachedUser: vi.fn(),
}));

vi.mock('config/database.config', () => ({
    prisma: {
        employee: { findMany: mocks.findMany, update: mocks.updateEmployee },
        employeeActivity: { create: mocks.createActivity },
    },
}));
vi.mock('config/cache.config', () => ({
    redis: { get: mocks.cachedGet, set: vi.fn(async () => 'OK'), del: mocks.cacheDel },
    dropByPattern: mocks.dropByPattern,
    jitter: (ttl: number) => ttl,
    singleFlight: (_key: string, fn: () => unknown) => fn(),
    REDIS_TTL: 60,
    PAGE_SIZE: 10,
}));
vi.mock('core/emitter', () => ({ emitToAll: mocks.emitToAll, emitToUser: mocks.emitToUser }));
vi.mock('util/logger.util', () => ({ default: { error: mocks.logError } }));
vi.mock('util/list.util', () => ({ cacheAsideList: mocks.cacheAsideList, EMPTY_PAGE: {} }));
vi.mock('util/token.util', () => ({
    rotateAccessToken: () => 'access-token',
    getCachedPermissions: async () => [{ module: 'EMPLOYEES', status: 'WRITE' }],
    getCachedUser: mocks.getCachedUser,
    invalidateUser: mocks.invalidateUser,
    cookieValues: () => ['access-token'],
    verifyAccess: async () => ({ id: 'recent', device: 'device', type: 'access' }),
    verifyFirst: async (tokens: string[], verify: (token: string) => unknown) => ({
        token: tokens[0],
        decoded: await verify(tokens[0]!),
    }),
}));
vi.mock('modules/broadcasts/broadcasts.service', () => ({}));
vi.mock('modules/timetables/leaves/leaves.service', () => ({}));
vi.mock('modules/checklists/checklists.cache', () => ({}));
vi.mock('util/office.util', () => ({}));
vi.mock('modules/attendance/records/records.service', () => ({}));
vi.mock('modules/performance/analyze/analyze.service', () => ({}));
vi.mock('modules/employees/employees.storage', () => ({}));
vi.mock('util/file.util', () => ({}));
vi.mock('modules/authenticate/pin/pin.service', () => ({
    pinStatus: async () => ({ pin_enabled: false, pin_updated_at: null }),
}));

import { employeePresence, getActivityStatus, LATEST_ACTIVITY_SELECT } from 'util/activity.util';
import { findLatestEmployeeActivities } from 'modules/attendance/activity/activity.model';
import { latestEmployeeActivities, withLatestEmployeeActivity } from 'modules/employees/employees.activity';
import { run, start, stop } from 'modules/employees/employees.activity.job';
import { shapeEmployee, shapeListEmployee, shapeSocketEmployee } from 'modules/employees/employees.view';
import { LIST_SELECT, DETAIL_SELECT, SEARCH_LIST_SELECT } from 'modules/employees/employees.constants';
import { listEmployees, read, searchEmployees } from 'modules/employees/employees.service';
import { shapeAuthEmployee } from 'modules/authenticate/otp/otp.view';
import { refreshAccessToken } from 'modules/authenticate/token/token.service';
import { trackActivity } from 'middleware/activity.middleware';
import employeesRoutes from 'modules/employees/employees.routes';

const at = new Date('2026-11-18T10:00:00.000Z');
const latestRows = () => [
    { id: 'recent', activities: [{ created_at: at }] },
    { id: 'never', activities: [] },
];
const expected = [
    { id: 'recent', activity: { status: 'ONLINE', expires_at: at.getTime() / 1000 + 300 } },
    { id: 'never', activity: { status: 'OFFLINE', expires_at: null } },
];

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(at);
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue(latestRows());
    mocks.createActivity.mockResolvedValue({ created_at: at });
    mocks.getCachedUser.mockResolvedValue({
        id: 'recent',
        phone_code: '+91',
        deleted_at: null,
        pin_enabled: false,
        pin_updated_at: null,
    });
});

afterEach(() => {
    stop();
    vi.useRealTimers();
});

describe('employee presence data', () => {
    it('selects only the newest activity on every directory employee query', async () => {
        for (const select of [LIST_SELECT, DETAIL_SELECT, SEARCH_LIST_SELECT]) {
            expect(select.activities).toEqual({
                orderBy: { created_at: 'desc' },
                take: 1,
                select: { created_at: true },
            });
        }
        await findLatestEmployeeActivities(['recent']);
        expect(mocks.findMany).toHaveBeenCalledWith({
            where: { id: { in: ['recent'] } },
            select: { id: true, ...LATEST_ACTIVITY_SELECT },
        });
        await expect(latestEmployeeActivities()).resolves.toEqual(expected);
    });

    it('uses account creation for never-active employees in list, detail, and mutation payloads', () => {
        for (const activities of [[{ created_at: at }], []]) {
            const employee: Parameters<typeof shapeEmployee>[0] = {
                id: 'employee',
                created_at: new Date(at.getTime() - 86400_000),
                settings: [],
                deleted_at: null,
                permissions: [],
                activities,
                records: [],
                members: [],
                addresses: [],
                accounts: [],
                birth_date: null,
                name: 'Employee',
                phone_code: '+91',
                phone: '1234567890',
                designation: 'Tester',
                department: 'Engineering',
                email: 'employee@example.com',
                start_time: '09:00',
                working_hours: 8,
                break_duration: 30,
                gender: 'OTHER',
                qualification: 'BACHELORS',
                blood_group: 'A_POS',
                avatar_url: null,
                marital_status: null,
                nationality: null,
                religion: null,
                pin_hash: null,
                pin_updated_at: null,
            };
            const presence = activities.length
                ? { activity: { status: 'ONLINE', expires_at: at.getTime() / 1000 + 300 } }
                : { activity: { status: 'OFFLINE', expires_at: employee.created_at.getTime() / 1000 } };
            const outputs = [shapeListEmployee(employee), shapeSocketEmployee(employee), shapeEmployee(employee)];
            for (const output of outputs) {
                expect(output).toMatchObject(presence);
                expect(output).not.toHaveProperty('activities');
                expect(output).not.toHaveProperty('last_activity_at');
            }
        }
    });

    it('replaces stale cached list, search, and detail activity without changing employee order', async () => {
        const items = [
            { id: 'never', activity: 'ONLINE' },
            { id: 'recent', activity: 'OFFLINE' },
        ];
        const pagination = { current_page: 1, total_pages: 1, has_next: false };
        mocks.cacheAsideList.mockResolvedValue({ items, pagination });
        mocks.cachedGet.mockResolvedValue(JSON.stringify(items[1]));

        for (const result of [await listEmployees(), await searchEmployees('recent')]) {
            expect(result).toEqual({ employees: [expected[1], expected[0]], pagination });
        }
        await expect(read('recent')).resolves.toEqual(expected[0]);
        expect(mocks.findMany).toHaveBeenCalledTimes(3);
    });

    it('skips database work for an empty page', async () => {
        await expect(withLatestEmployeeActivity([])).resolves.toEqual([]);
        expect(mocks.findMany).not.toHaveBeenCalled();
    });

    it('includes presence in sign-in and refresh employee JSON, refreshing cached auth activity', async () => {
        const user = {
            id: 'recent',
            name: 'Employee',
            phone: '1234567890',
            phone_code: '+44',
            designation: 'Tester',
            avatar_url: null,
            settings: [],
            note: null,
            deleted_at: null,
            activities: [{ created_at: at }],
        };
        expect(shapeAuthEmployee(user)).toMatchObject({ ...expected[0], phone_code: '+44' });
        expect(shapeAuthEmployee({ ...user, activities: [] })).toMatchObject({
            activity: { status: 'OFFLINE', expires_at: null },
            pin_enabled: false,
            pin_updated_at: null,
        });
        const result = await refreshAccessToken('device', {
            id: 'recent',
            name: 'Employee',
            phone: '1234567890',
            phone_code: '+44',
            designation: 'Tester',
            note: '',
            is_owner: false,
            activity: { status: 'OFFLINE', expires_at: null },
            pin_enabled: false,
            pin_updated_at: null,
        });
        expect(result.employee).toMatchObject({ ...expected[0], phone_code: '+44' });
    });

    it.each([
        [0, 'ONLINE'],
        [5 * 60_000, 'ONLINE'],
        [5 * 60_000 + 1, 'IDLE'],
        [15 * 60_000, 'IDLE'],
        [15 * 60_000 + 1, 'OFFLINE'],
    ])('classifies activity %i milliseconds old as %s', (age, status) => {
        expect(getActivityStatus(new Date(at.getTime() - age).toISOString(), at.getTime())).toBe(status);
    });

    it('treats missing and invalid last activity as offline', () => {
        expect(getActivityStatus(null)).toBe('OFFLINE');
        expect(getActivityStatus('invalid')).toBe('OFFLINE');
    });

    it.each([
        [5 * 60_000, 'ONLINE', 300],
        [5 * 60_000 + 1, 'IDLE', 900],
        [15 * 60_000, 'IDLE', 900],
        [15 * 60_000 + 1, 'OFFLINE', 900],
    ])('returns the correct status and transition expiry at age %i (%s)', (age, status, offset) => {
        expect(employeePresence([{ created_at: at }], at.getTime() + age)).toEqual({
            activity: { status, expires_at: at.getTime() / 1000 + offset },
        });
    });
});

describe('employee presence broadcasts', () => {
    it('emits complete presence snapshots once a minute and stops cleanly', async () => {
        vi.useFakeTimers();
        start();
        start();
        await vi.advanceTimersByTimeAsync(59_999);
        expect(mocks.emitToAll).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(mocks.emitToAll).toHaveBeenCalledExactlyOnceWith('employees:activity', { employees: expected });
        await vi.advanceTimersByTimeAsync(60_000);
        expect(mocks.emitToAll).toHaveBeenCalledTimes(2);
        stop();
        await vi.advanceTimersByTimeAsync(60_000);
        expect(mocks.emitToAll).toHaveBeenCalledTimes(2);
        expect(mocks.createActivity).not.toHaveBeenCalled();
    });

    it('does not overlap slow database reads and recovers after a failed read', async () => {
        let rejectRead!: (error: Error) => void;
        mocks.findMany.mockReturnValueOnce(
            new Promise((_resolve, reject) => {
                rejectRead = reject;
            }),
        );
        const first = run();
        await run();
        expect(mocks.findMany).toHaveBeenCalledTimes(1);
        rejectRead(new Error('database unavailable'));
        await expect(first).rejects.toThrow('database unavailable');
        expect(mocks.emitToAll).not.toHaveBeenCalled();
        await run();
        expect(mocks.emitToAll).toHaveBeenCalledExactlyOnceWith('employees:activity', { employees: expected });
    });
});

describe('activity tracking', () => {
    const request = (path: string, method = 'GET', user?: Request['user']) => {
        const res = new EventEmitter();
        const req = { path, method, user } as Request;
        const next = vi.fn();
        trackActivity(req, res as Response, next);
        expect(next).toHaveBeenCalledOnce();
        return { req, res };
    };
    const user = { id: 'recent' } as Request['user'];

    it('tracks the authenticated note route once while saving the note and preserving directory caches', async () => {
        vi.useRealTimers();
        const app = express();
        app.use(trackActivity);
        app.use(express.json());
        app.use((req, _res, next) => {
            req.cookies = { csrf: 'csrf-token' };
            next();
        });
        app.use('/api/v1/employees', employeesRoutes);
        const server = app.listen(0, '127.0.0.1');
        try {
            await once(server, 'listening');
            const { port } = server.address() as AddressInfo;
            const response = await fetch(`http://127.0.0.1:${port}/api/v1/employees/me/note/modify`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': 'csrf-token' },
                body: JSON.stringify({ content: 'Updated note' }),
            });
            expect(response.status).toBe(200);
            await response.json();
            expect(mocks.updateEmployee).toHaveBeenCalledExactlyOnceWith({
                where: { id: 'recent' },
                data: { note: 'Updated note' },
            });
            expect(mocks.invalidateUser).toHaveBeenCalledExactlyOnceWith('recent');
            expect(mocks.createActivity).toHaveBeenCalledTimes(1);
            expect(mocks.emitToUser).toHaveBeenCalledExactlyOnceWith('recent', 'employees:note:modify', {
                content: 'Updated note',
            });
            expect(mocks.emitToAll).toHaveBeenCalledExactlyOnceWith('employees:activity', { employees: [expected[0]] });
            expect(mocks.findMany).not.toHaveBeenCalled();
            expect(mocks.cacheDel).not.toHaveBeenCalled();
            expect(mocks.dropByPattern).not.toHaveBeenCalled();
        } finally {
            server.closeAllConnections();
            await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
        }
    });

    it.each([
        ['GET', '/api/v1/employees/list'],
        ['POST', '/api/v1/employees/create'],
        ['PUT', '/api/v1/employees/me/note/modify'],
        ['PATCH', '/api/v1/employees/recent/modify'],
        ['DELETE', '/api/v1/employees/recent/deactivate'],
        ['POST', '/api/v1/authenticate/token/refresh'],
        ['POST', '/api/v1/authenticate/token/revoke'],
    ])('records %s %s once and broadcasts only that employee after persistence', async (method, path) => {
        let persist!: (row: { created_at: Date }) => void;
        mocks.createActivity.mockReturnValueOnce(new Promise((resolve) => (persist = resolve)));
        // Authentication runs downstream of the global tracker, including for notes and token refresh.
        const { req, res } = request(path, method);
        req.user = user;
        expect(mocks.createActivity).not.toHaveBeenCalled();
        res.emit('finish');
        res.emit('finish');
        expect(mocks.createActivity).toHaveBeenCalledExactlyOnceWith({
            data: { employee_id: 'recent' },
            select: { created_at: true },
        });
        expect(mocks.emitToAll).not.toHaveBeenCalled();
        persist({ created_at: at });
        await Promise.resolve();
        expect(mocks.emitToAll).toHaveBeenCalledExactlyOnceWith('employees:activity', { employees: [expected[0]] });
        expect(mocks.findMany).not.toHaveBeenCalled();
        expect(mocks.cacheDel).not.toHaveBeenCalled();
        expect(mocks.dropByPattern).not.toHaveBeenCalled();
    });

    it('does not record anonymous requests or authenticated socket transports', async () => {
        for (const path of ['/api/v1/ws', '/api/v1/ws/', '/api/v1/ws/socket.io']) {
            request(path, 'GET', user).res.emit('finish');
        }
        request('/api/v1/authenticate/otp/request', 'POST').res.emit('finish');
        request('/api/v1/projects/public/show').res.emit('finish');
        request('/health').res.emit('finish');
        await Promise.resolve();
        expect(mocks.createActivity).not.toHaveBeenCalled();
        expect(mocks.emitToAll).not.toHaveBeenCalled();
    });

    it('logs a failed activity insert without broadcasting or disturbing caches', async () => {
        mocks.createActivity.mockRejectedValueOnce(new Error('database unavailable'));
        request('/api/v1/employees/list', 'GET', user).res.emit('finish');
        await Promise.resolve();
        await Promise.resolve();
        expect(mocks.logError).toHaveBeenCalledExactlyOnceWith(
            '[ActivityTracking] Failed to record activity for recent: database unavailable',
        );
        expect(mocks.emitToAll).not.toHaveBeenCalled();
        expect(mocks.findMany).not.toHaveBeenCalled();
        expect(mocks.cacheDel).not.toHaveBeenCalled();
        expect(mocks.dropByPattern).not.toHaveBeenCalled();
    });

    it('uses each persisted timestamp when concurrent activity writes finish out of order', async () => {
        let finishEarlier!: (row: { created_at: Date }) => void;
        let finishLater!: (row: { created_at: Date }) => void;
        const earlier = new Date(at.getTime() + 123);
        const later = new Date(at.getTime() + 10_456);
        mocks.createActivity
            .mockReturnValueOnce(new Promise((resolve) => (finishEarlier = resolve)))
            .mockReturnValueOnce(new Promise((resolve) => (finishLater = resolve)));
        request('/api/v1/employees/list', 'GET', user).res.emit('finish');
        request('/api/v1/employees/me/note/modify', 'PUT', user).res.emit('finish');
        vi.setSystemTime(at.getTime() + 60_000);
        finishLater({ created_at: later });
        await Promise.resolve();
        finishEarlier({ created_at: earlier });
        await Promise.resolve();
        for (const [index, timestamp] of [later, earlier].entries()) {
            expect(mocks.emitToAll).toHaveBeenNthCalledWith(index + 1, 'employees:activity', {
                employees: [
                    { id: 'recent', activity: { status: 'ONLINE', expires_at: timestamp.getTime() / 1000 + 300 } },
                ],
            });
        }
        expect(mocks.findMany).not.toHaveBeenCalled();
    });
});
