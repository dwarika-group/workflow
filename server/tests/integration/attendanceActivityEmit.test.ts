import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { createServer } from 'node:http';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { setup as setupSocket } from 'core/socket';
import { generateTokens, revokeAllRefreshTokens } from 'util/token.util';
import { withLatestEmployeeActivity } from 'modules/employees/employees.activity';
import { prisma } from 'config/database.config';
import { cacheLatestActivity, loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { recordActivity } from 'modules/attendance/activity/activity.service';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { fromZonedWallClock, toZonedUTCDay } from 'util/timezone.util';
import { createScope, createEmployee } from '../fixtures';

interface Emission {
    event: string;
    data: unknown;
}

const emissions = vi.hoisted(() => [] as Emission[]);
const workerReply = vi.hoisted(() => ({ employeeId: '' }));

vi.mock('core/emitter', async (importOriginal) => ({
    ...(await importOriginal<typeof import('core/emitter')>()),
    emitToAll: (event: string, data: unknown) => emissions.push({ event, data }),
}));

vi.mock('worker_threads', async (importOriginal) => {
    const actual = await importOriginal<typeof import('worker_threads')>();
    const { EventEmitter } = await import('node:events');
    const { inferAttendance } = await import('modules/attendance/activity/activity.attendance');
    class FakeWorker extends EventEmitter {
        constructor(
            _path: string,
            {
                workerData,
            }: {
                workerData: import('modules/attendance/activity/activity.types').ActivityWorkerInput;
            },
        ) {
            super();
            const ours = workerData.employeeId === workerReply.employeeId;
            setImmediate(() =>
                this.emit('message', {
                    employeeId: workerData.employeeId,
                    results: ours
                        ? workerData.groups.map((group) =>
                              inferAttendance(group, workerData.workingHours, workerData.breakDuration, 2),
                          )
                        : [],
                }),
            );
        }
    }
    return { ...actual, Worker: FakeWorker, default: { ...actual, Worker: FakeWorker } };
});

import { run } from 'modules/attendance/activity/activity.job';

const LAZY_ANALYZE_SERVICE = 'modules/performance/analyze/analyze.service';

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;

let scope = createScope();

beforeAll(() => {
    moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
        if (request === LAZY_ANALYZE_SERVICE) return { invalidateAnalyze: async () => undefined };
        return originalLoad.call(this, request, ...rest);
    };
});

afterAll(() => {
    moduleInternals._load = originalLoad;
});

afterEach(async () => {
    vi.useRealTimers();
    await prisma.attendance.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeeActivity.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
    emissions.length = 0;
});

const localTime = (daysAgo: number, hour: number) => {
    const wallClock = toZonedUTCDay(new Date());
    wallClock.setUTCDate(wallClock.getUTCDate() - daysAgo);
    wallClock.setUTCHours(hour);
    return fromZonedWallClock(wallClock);
};

describe('attendance made overnight from app activity', () => {
    it.each([
        { startTime: '09:00', daysAgo: [1, 1, 1, 1], hours: [8, 9, 17, 18] },
        { startTime: '22:00', daysAgo: [2, 2, 1, 1], hours: [21, 22, 6, 7] },
    ])(
        'records early arrivals and overtime for a shift starting at $startTime',
        async ({ startTime, daysAgo, hours }) => {
            vi.useFakeTimers({ toFake: ['Date'] });
            vi.setSystemTime(fromZonedWallClock(new Date('2026-12-02T03:00:00Z')));
            const employee = await createEmployee(scope, 'activity attendance');
            await prisma.employee.update({
                where: { id: employee.id },
                data: { start_time: startTime, working_hours: 8 },
            });
            await prisma.employeeSetting.create({
                data: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE, status: true },
            });
            const activity = await Promise.all(
                hours.map((hour, i) =>
                    prisma.employeeActivity.create({
                        data: { employee_id: employee.id, created_at: localTime(daysAgo[i]!, hour) },
                        select: { id: true, created_at: true },
                    }),
                ),
            );
            const ongoingShift =
                startTime === '22:00'
                    ? await prisma.employeeActivity.create({
                          data: { employee_id: employee.id, created_at: localTime(1, 22) },
                          select: { id: true },
                      })
                    : null;
            workerReply.employeeId = employee.id;

            await run();

            const records = await prisma.attendance.findMany({
                where: { employee_id: employee.id },
                orderBy: { checked_at: 'asc' },
                select: { id: true, checked_at: true },
            });
            expect(records.map(({ checked_at }) => checked_at)).toEqual([
                activity[0]!.created_at,
                activity[3]!.created_at,
            ]);
            const sent = emissions
                .filter((e) => e.event === 'attendance:records:create')
                .map((e) => (e.data as { record: { id: string } }).record.id);
            expect(sent.sort()).toEqual(records.map((r) => r.id).sort());

            const processed = await prisma.employeeActivity.findMany({
                where: { id: { in: activity.map(({ id }) => id) } },
                orderBy: { created_at: 'asc' },
                select: { executed_at: true },
            });
            expect(processed.map(({ executed_at }) => executed_at)).toEqual([
                activity[0]!.created_at,
                expect.any(Date),
                expect.any(Date),
                activity[3]!.created_at,
            ]);
            if (ongoingShift) {
                expect(await prisma.employeeActivity.findUnique({ where: { id: ongoingShift.id } })).toHaveProperty(
                    'executed_at',
                    null,
                );
            }
        },
    );
});

it('keeps and broadcasts the newest activity when writes complete out of order', async () => {
    const employee = await createEmployee(scope, 'cached employee activity');
    expect((await loadActivitySnapshots([employee.id])).get(employee.id)?.activityAt).toBeUndefined();

    await recordActivity(employee.id);
    const latest = (await loadActivitySnapshots([employee.id])).get(employee.id)?.activityAt;
    expect(latest).toBeTypeOf('number');
    expect(await cacheLatestActivity(employee.id, new Date(latest! - 1000))).toEqual(new Date(latest!));
    expect(emissions).toContainEqual({
        event: 'employees:activity',
        data: {
            employees: [
                {
                    id: employee.id,
                    activity: { status: 'ONLINE', active_at: latest! / 1000, connected: false, at: expect.any(Number) },
                },
            ],
        },
    });
});

it('shows a connected socket as Idle and acknowledges lock Undo', async () => {
    vi.stubEnv('JWT_ACCESS_SECRET', 'activity-socket-test-access');
    vi.stubEnv('JWT_REFRESH_SECRET', 'activity-socket-test-refresh');
    const employee = await createEmployee(scope, 'activity socket');
    const { access_token } = await generateTokens(employee);
    const server = createServer();
    const io = setupSocket(server);
    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const port = (server.address() as AddressInfo).port;
        const url = `http://127.0.0.1:${port}/api/v1/ws/?EIO=4&transport=polling`;
        const headers = { Cookie: `access=${access_token}`, 'Content-Type': 'text/plain' };
        const request = async (path: string, body?: string) => {
            const response = await fetch(path, {
                method: body === undefined ? 'GET' : 'POST',
                headers,
                body,
                signal: AbortSignal.timeout(3_000),
            });
            expect(response.status).toBe(200);
            return response.text();
        };
        const opening = await request(url);
        expect(opening[0]).toBe('0');
        const sid = (JSON.parse(opening.slice(1)) as { sid: string }).sid;
        const poll = `${url}&sid=${sid}`;
        await request(poll, '40');
        expect(await request(poll)).toMatch(/^40/);

        expect(await prisma.employeeActivity.count({ where: { employee_id: employee.id } })).toBe(0);
        expect((await withLatestEmployeeActivity([employee]))[0]?.activity).toMatchObject({
            status: 'IDLE',
            active_at: null,
            connected: true,
        });

        await recordActivity(employee.id);
        await request(poll, '421["employees:lock-undo"]');
        expect(await request(poll)).toContain('431[true]');
        const rows = await prisma.employeeActivity.findMany({ where: { employee_id: employee.id } });
        expect(rows.map((row) => row.is_lock_undo).sort()).toEqual([false, true]);
        const presence = (await withLatestEmployeeActivity([employee]))[0]?.activity;
        expect(presence).toMatchObject({
            status: 'ONLINE',
            active_at: rows.find((row) => !row.is_lock_undo)!.created_at.getTime() / 1000,
            connected: true,
        });
    } finally {
        await io.close();
        await revokeAllRefreshTokens(employee.id);
        vi.unstubAllEnvs();
    }
});
