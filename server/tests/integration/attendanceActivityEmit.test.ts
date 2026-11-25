import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { prisma } from 'config/database.config';
import { cacheLatestActivity, loadActivitySnapshots } from 'modules/attendance/activity/activity.cache';
import { recordActivity } from 'modules/attendance/activity/activity.service';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { createScope, createEmployee } from '../fixtures';

interface Emission {
    event: string;
    data: unknown;
}

const emissions = vi.hoisted(() => [] as Emission[]);
const workerReply = vi.hoisted(() => ({ employeeId: '', winners: [] as { id: string; center: number }[] }));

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
            { workerData }: { workerData: { employeeId: string; groups: { dateKey: string }[] } },
        ) {
            super();
            const ours = workerData.employeeId === workerReply.employeeId;
            setImmediate(() =>
                this.emit('message', {
                    employeeId: workerData.employeeId,
                    results: ours
                        ? workerData.groups.map((g) => ({ dateKey: g.dateKey, winners: workerReply.winners }))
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
    await prisma.attendance.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeeActivity.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
    emissions.length = 0;
});

const yesterdayAt = (hour: number) => {
    const at = new Date();
    at.setDate(at.getDate() - 1);
    at.setHours(hour, 0, 0, 0);
    return at;
};

describe('attendance made overnight from app activity', () => {
    it('is sent live to every open Attendance page, like attendance recorded by a device', async () => {
        const employee = await createEmployee(scope, 'activity attendance');
        await prisma.employeeSetting.create({
            data: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE, status: true },
        });
        const activity = await Promise.all(
            [9, 18].map((hour) =>
                prisma.employeeActivity.create({
                    data: { employee_id: employee.id, created_at: yesterdayAt(hour) },
                    select: { id: true, created_at: true },
                }),
            ),
        );
        workerReply.employeeId = employee.id;
        workerReply.winners = activity.map((a) => ({ id: a.id, center: a.created_at.getTime() }));

        await run();

        const records = await prisma.attendance.findMany({ where: { employee_id: employee.id }, select: { id: true } });
        const sent = emissions
            .filter((e) => e.event === 'attendance:records:create')
            .map((e) => (e.data as { record: { id: string } }).record.id);
        expect(records).toHaveLength(2);
        expect(sent.sort()).toEqual(records.map((r) => r.id).sort());
    });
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
