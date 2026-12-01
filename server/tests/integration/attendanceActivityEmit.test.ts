import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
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
    class FakeWorker extends EventEmitter {
        constructor(
            _path: string,
            {
                workerData,
            }: {
                workerData: {
                    employeeId: string;
                    groups: import('modules/attendance/activity/activity.types').ActivityDateGroup[];
                };
            },
        ) {
            super();
            const ours = workerData.employeeId === workerReply.employeeId;
            setImmediate(() =>
                this.emit('message', {
                    employeeId: workerData.employeeId,
                    results: ours
                        ? workerData.groups.map(({ dateKey, points }) => ({
                              dateKey,
                              winners:
                                  points.length >= 2
                                      ? [points[0]!, points[points.length - 1]!].map(({ id, ts }) => ({
                                            id,
                                            center: ts,
                                        }))
                                      : null,
                          }))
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
        'records only the scheduled window starting at $startTime and marks every activity processed',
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
                activity[1]!.created_at,
                activity[2]!.created_at,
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
                expect.any(Date),
                activity[1]!.created_at,
                activity[2]!.created_at,
                expect.any(Date),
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
    expect((await loadActivitySnapshots([employee.id])).get(employee.id)).toHaveProperty('createdAt');

    await recordActivity(employee.id);
    const latest = (await loadActivitySnapshots([employee.id])).get(employee.id)?.activityAt;
    expect(latest).toBeTypeOf('number');
    expect(await cacheLatestActivity(employee.id, new Date(latest! - 1000))).toEqual(new Date(latest!));
    expect(emissions).toContainEqual({
        event: 'employees:activity',
        data: { employees: [{ id: employee.id, activity: { status: 'ONLINE', expires_at: latest! / 1000 + 300 } }] },
    });
});
