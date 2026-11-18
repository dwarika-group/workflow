import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
    findMany: vi.fn(),
    createActivity: vi.fn(async () => ({})),
    emitToAll: vi.fn(),
    cachedGet: vi.fn(),
    cacheAsideList: vi.fn(),
}));

vi.mock('config/database.config', () => ({
    prisma: { employee: { findMany: mocks.findMany }, employeeActivity: { create: mocks.createActivity } },
}));
vi.mock('config/cache.config', () => ({
    redis: { get: mocks.cachedGet, set: vi.fn(async () => 'OK') },
    jitter: (ttl: number) => ttl,
    singleFlight: (_key: string, fn: () => unknown) => fn(),
    REDIS_TTL: 60,
    PAGE_SIZE: 10,
}));
vi.mock('core/emitter', () => ({ emitToAll: mocks.emitToAll }));
vi.mock('util/list.util', () => ({ cacheAsideList: mocks.cacheAsideList, EMPTY_PAGE: {} }));
vi.mock('util/token.util', () => ({
    rotateAccessToken: () => 'access-token',
    getCachedPermissions: async () => [],
}));
vi.mock('modules/broadcasts/broadcasts.service', () => ({}));
vi.mock('modules/timetables/leaves/leaves.service', () => ({}));
vi.mock('modules/checklists/checklists.cache', () => ({}));
vi.mock('util/office.util', () => ({}));
vi.mock('modules/attendance/records/records.service', () => ({}));
vi.mock('modules/performance/analyze/analyze.service', () => ({}));
vi.mock('modules/employees/employees.storage', () => ({}));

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

    it('includes status and Unix expiry or explicit null in list, detail, and mutation payloads', () => {
        for (const activities of [[{ created_at: at }], []]) {
            const employee: Parameters<typeof shapeEmployee>[0] = {
                id: 'employee',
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
            };
            const presence = activities.length
                ? { activity: { status: 'ONLINE', expires_at: at.getTime() / 1000 + 300 } }
                : { activity: { status: 'OFFLINE', expires_at: null } };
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
            designation: 'Tester',
            avatar_url: null,
            settings: [],
            note: null,
            deleted_at: null,
            activities: [{ created_at: at }],
        };
        expect(shapeAuthEmployee(user)).toMatchObject(expected[0]!);
        expect(shapeAuthEmployee({ ...user, activities: [] })).toMatchObject({
            activity: { status: 'OFFLINE', expires_at: null },
        });
        const result = await refreshAccessToken('device', {
            id: 'recent',
            name: 'Employee',
            phone: '1234567890',
            designation: 'Tester',
            note: '',
            is_owner: false,
            activity: { status: 'OFFLINE', expires_at: null },
        });
        expect(result.employee).toMatchObject(expected[0]!);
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
    it('records authenticated API usage without renewal or socket traffic extending presence', async () => {
        for (const requestPath of ['/api/v1/authenticate/token/refresh', '/api/v1/ws', '/api/v1/ws/']) {
            const res = new EventEmitter();
            const next = vi.fn();
            trackActivity({ path: requestPath, user: { id: 'recent' } } as Request, res as Response, next);
            res.emit('finish');
            expect(next).toHaveBeenCalledOnce();
        }
        expect(mocks.createActivity).not.toHaveBeenCalled();

        const res = new EventEmitter();
        trackActivity({ path: '/api/v1/employees/list', user: { id: 'recent' } } as Request, res as Response, vi.fn());
        res.emit('finish');
        expect(mocks.createActivity).toHaveBeenCalledWith({ data: { employee_id: 'recent' } });
    });
});
