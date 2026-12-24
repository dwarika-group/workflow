import { EventEmitter, once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Prisma } from '@prisma/client';
import express from 'express';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { encodeRedisRecord } from 'config/redisRecord.config';

const mocks = vi.hoisted(() => ({
    findMany: vi.fn(),
    updateEmployee: vi.fn(),
    createActivity: vi.fn<() => Promise<{ created_at: Date }>>(),
    emitToAll: vi.fn(),
    emitToUser: vi.fn(),
    cachedGet: vi.fn(),
    activityCache: new Map<string, string>(),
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
    redis: {
        get: (key: string) => mocks.activityCache.get(key) ?? mocks.cachedGet(key) ?? null,
        mget: async (...keys: string[]) => keys.map((key) => mocks.activityCache.get(key) ?? null),
        set: async (key: string, value: string) => {
            if (mocks.activityCache.has(key)) return null;
            mocks.activityCache.set(key, value);
            return 'OK';
        },
        eval: async (
            _script: string,
            _count: number,
            key: string,
            activityAt: number,
            _ttl: number,
            record: string,
        ) => {
            const current = JSON.parse(mocks.activityCache.get(key) ?? '{}') as { data?: { activityAt?: number } };
            const latest = current.data?.activityAt;
            if (latest !== undefined && latest >= activityAt) return latest;
            mocks.activityCache.set(key, record);
            return activityAt;
        },
        del: mocks.cacheDel,
    },
    dropByPattern: mocks.dropByPattern,
    jitter: (ttl: number) => ttl,
    singleFlight: (_key: string, fn: () => unknown) => fn(),
}));
vi.mock('core/emitter', () => ({ emitToAll: mocks.emitToAll, emitToUser: mocks.emitToUser }));
vi.mock('util/logger.util', () => ({ default: { error: mocks.logError } }));
vi.mock('util/list.util', async (original) => ({
    ...(await original<typeof import('util/list.util')>()),
    cacheAsideList: mocks.cacheAsideList,
    EMPTY_PAGE: {},
}));
vi.mock('util/token.util', () => ({
    rotateAccessToken: () => 'access-token',
    readCachedPermissions: async () => [{ module: 'EMPLOYEES', status: 'WRITE' }],
    readCachedUser: mocks.getCachedUser,
    invalidateUser: mocks.invalidateUser,
    cookieValues: () => ['access-token'],
    verifyAccess: async () => ({ sub: 'recent', tty: 'ACCESS' }),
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
    pinStatus: async () => ({}),
}));
vi.mock('modules/storage/storage.service', () => ({
    readStorageSummary: async () => ({ enabled: false, limit: 0, used: 0, left: 0, max: 0 }),
}));

import { employeePresence, getActivityStatus, LATEST_ACTIVITY_SELECT } from 'util/activity.util';
import { findLatestEmployeeActivities } from 'modules/attendance/activity/activity.model';
import { withLatestEmployeeActivity } from 'modules/employees/employees.activity';
import { shapeEmployee, shapeListEmployee, shapeSocketEmployee } from 'modules/employees/employees.view';
import { LIST_SELECT, DETAIL_SELECT } from 'modules/employees/employees.constants';
import { listEmployees, read, readSessionEmployee } from 'modules/employees/employees.service';
import { buildUserShape } from 'util/user.util';
import { refreshAccessToken } from 'modules/authenticate/token/token.service';
import { trackActivity } from 'middleware/activity.middleware';
import employeesRoutes from 'modules/employees/employees.routes';
import { recordInteraction } from 'modules/attendance/activity/activity.service';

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
    mocks.activityCache.clear();
    mocks.findMany.mockResolvedValue(latestRows());
    mocks.createActivity.mockResolvedValue({ created_at: at });
    mocks.getCachedUser.mockResolvedValue({
        id: 'recent',
        phone_code: '+91',
        deleted_at: null,
    });
});

afterEach(() => {
    vi.useRealTimers();
});

describe('employee presence data', () => {
    it('selects only the newest activity when the directory cache needs it', async () => {
        for (const select of [LIST_SELECT, DETAIL_SELECT]) {
            expect(select.activities).toEqual({
                where: { is_lock_undo: false },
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
        await expect(withLatestEmployeeActivity([{ id: 'recent' }, { id: 'never' }])).resolves.toEqual(expected);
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
                marital_status: null,
                nationality: null,
                religion: null,
                pin_hash: null,
                locked_at: null,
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

    it('replaces stale cached list and detail activity without changing employee order', async () => {
        const items = [
            { id: 'never', activity: 'ONLINE' },
            { id: 'recent', activity: 'OFFLINE' },
        ];
        const pagination = { current_page: 1, total_pages: 1, has_next: false };
        mocks.cacheAsideList.mockResolvedValue({ items, pagination });
        mocks.cachedGet.mockImplementation(async (key: string) => encodeRedisRecord(key, items[1]));

        expect(await listEmployees()).toEqual({ employees: [expected[1], expected[0]], pagination });
        await expect(read('recent')).resolves.toEqual(expected[0]);
        expect(mocks.findMany).toHaveBeenCalledTimes(1);

        vi.setSystemTime(at.getTime() + 5 * 60_000 + 1);
        expect((await read('recent')).activity.status).toBe('IDLE');
        vi.setSystemTime(at.getTime() + 15 * 60_000 + 1);
        expect((await read('recent')).activity.status).toBe('OFFLINE');
        expect(mocks.findMany).toHaveBeenCalledTimes(1);
    });

    it('skips database work for an empty page', async () => {
        await expect(withLatestEmployeeActivity([])).resolves.toEqual([]);
        expect(mocks.findMany).not.toHaveBeenCalled();
    });

    it('returns the registry profile with note and storage on refresh', async () => {
        const user = {
            id: 'recent',
            name: 'Employee',
            phone: '1234567890',
            phone_code: '+44',
            designation: 'Tester',
            records: [],
            settings: [],
            note: null,
            deleted_at: null,
            activities: [{ created_at: at }],
        };
        expect(buildUserShape(user)).toMatchObject({ ...expected[0], phone_code: '+44' });
        expect(buildUserShape({ ...user, note: richTextNote }).note).toBe(JSON.stringify(richTextNote));
        expect(buildUserShape({ ...user, activities: [] })).toMatchObject({
            activity: { status: 'OFFLINE', expires_at: null },
        });
        const account = {
            id: 'recent',
            name: 'Employee',
            phone: '1234567890',
            phone_code: '+44',
            designation: 'Tester',
            note: '',
            is_owner: false,
            activity: { status: 'OFFLINE' as const, expires_at: null },
        };
        mocks.findMany.mockImplementation(async (args: { select?: { settings?: unknown } }) =>
            args.select?.settings
                ? [
                      {
                          id: 'recent',
                          name: 'Employee',
                          phone: '1234567890',
                          phone_code: '+44',
                          designation: 'Tester',
                          settings: [],
                          permissions: [],
                          records: [],
                          deleted_at: null,
                          activities: [{ created_at: at }],
                      },
                  ]
                : latestRows(),
        );
        const result = await refreshAccessToken(account, {
            sub: 'recent',
            tty: 'REFRESH',
            sid: 'session',
        });
        expect(result.employee).toMatchObject({ ...expected[0], phone_code: '+44', note: '' });
        expect(result.employee).toHaveProperty('storage');
        expect(result).not.toHaveProperty('employee_id');
        await expect(readSessionEmployee(account)).resolves.toMatchObject({ ...expected[0], phone_code: '+44' });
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

const richTextNote = {
    format: 'workflow.note',
    version: 1,
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Updated note' }] }] },
    alignment: 'left',
};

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

    it.each([
        ['empty', '', Prisma.DbNull],
        ['rich-text', JSON.stringify(richTextNote), richTextNote],
    ])('tracks the authenticated note route once while saving a %s note', async (_format, content, storedNote) => {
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
                body: JSON.stringify({ content }),
            });
            expect(response.status).toBe(200);
            await response.json();
            expect(mocks.updateEmployee).toHaveBeenCalledExactlyOnceWith({
                where: { id: 'recent' },
                data: { note: storedNote },
            });
            expect(mocks.invalidateUser).toHaveBeenCalledExactlyOnceWith('recent');
            expect(mocks.createActivity).toHaveBeenCalledTimes(1);
            expect(mocks.emitToUser).toHaveBeenCalledExactlyOnceWith('recent', 'employees:note:modify', {
                content,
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

    it('records explicit lock Undo but ordinary interaction only refreshes Idle in Redis', async () => {
        await recordInteraction('recent');
        expect(mocks.createActivity).not.toHaveBeenCalled();
        expect(mocks.emitToAll).toHaveBeenLastCalledWith('employees:activity', {
            employees: [{ id: 'recent', activity: { status: 'IDLE', expires_at: at.getTime() / 1000 + 900 } }],
        });
        vi.advanceTimersByTime(10_000);
        mocks.createActivity.mockResolvedValueOnce({ created_at: new Date(Date.now()) });
        await recordInteraction('recent', true);
        expect(mocks.createActivity).toHaveBeenCalledExactlyOnceWith({
            data: { employee_id: 'recent', is_lock_undo: true },
            select: { created_at: true },
        });
        expect(mocks.emitToAll).toHaveBeenLastCalledWith('employees:activity', {
            employees: [{ id: 'recent', activity: { status: 'IDLE', expires_at: Date.now() / 1000 + 900 } }],
        });
        expect(mocks.findMany).not.toHaveBeenCalled();
    });

    it('skips passive reads and token renewal', () => {
        const { res } = request('/api/v1/authenticate/token/refresh', 'POST', user);
        res.emit('finish');
        const passive = new EventEmitter();
        trackActivity(
            {
                method: 'GET',
                path: '/api/v1/employees/list',
                headers: { 'x-activity': 'passive' },
                user,
            } as unknown as Request,
            passive as Response,
            vi.fn(),
        );
        passive.emit('finish');
        expect(mocks.createActivity).not.toHaveBeenCalled();
    });

    it.each([
        ['GET', '/api/v1/employees/list'],
        ['POST', '/api/v1/employees/create'],
        ['PUT', '/api/v1/employees/me/note/modify'],
        ['PATCH', '/api/v1/employees/recent/modify'],
        ['DELETE', '/api/v1/employees/recent/deactivate'],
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
        await vi.waitFor(() =>
            expect(mocks.emitToAll).toHaveBeenCalledExactlyOnceWith('employees:activity', { employees: [expected[0]] }),
        );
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

    it('keeps the latest timestamp when concurrent activity writes finish out of order', async () => {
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
        await vi.waitFor(() => expect(mocks.emitToAll).toHaveBeenCalledTimes(1));
        finishEarlier({ created_at: earlier });
        await vi.waitFor(() => expect(mocks.emitToAll).toHaveBeenCalledTimes(2));
        expect(mocks.emitToAll.mock.calls).toEqual(
            Array.from({ length: 2 }, () => [
                'employees:activity',
                {
                    employees: [
                        { id: 'recent', activity: { status: 'ONLINE', expires_at: later.getTime() / 1000 + 300 } },
                    ],
                },
            ]),
        );
        expect((await withLatestEmployeeActivity([{ id: 'recent' }]))[0]?.activity.expires_at).toBe(
            later.getTime() / 1000 + 300,
        );
        expect(mocks.findMany).not.toHaveBeenCalled();
    });
});
