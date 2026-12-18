import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { dropByPattern } from 'config/cache.config';
import { zonedDateAtMinutes } from 'util/timezone.util';
import { ATTENDANCE_RECORDS_LIST_PATTERN } from 'modules/attendance/records/records.constants';
import {
    listAttendance,
    summarizeAttendance,
    invalidateEmployeeSummary,
} from 'modules/attendance/records/records.service';
import { analyzeEmployee, invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { createEmployee, createScope, pickEmployees } from '../fixtures';

const range = { from: new Date('2031-03-01T12:00:00Z'), to: new Date('2031-03-31T12:00:00Z') };

const deviceIds: string[] = [];
let employeeId: string | null = null;

const createDevice = async (label: string) => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const device = await prisma.attendanceDevice.create({
        data: {
            name: `Test summary device ${label}`,
            timezone: 'Asia/Kolkata',
            serial_number: `TST-${suffix}`,
            mac_address: `T:${suffix}`,
            wifi_ssid: 'test',
            wifi_password: 'test',
        },
    });
    deviceIds.push(device.id);
    return device;
};

const punch = (employee_id: string, device_id: string, day: string, status: 'IN' | 'OUT', minutes: number) => ({
    employee_id,
    device_id,
    status,
    checked_at: zonedDateAtMinutes(new Date(`2031-03-${day}T12:00:00Z`), minutes),
});

const resetCaches = (id: string) =>
    Promise.all([
        invalidateEmployeeSummary(id),
        dropByPattern(ATTENDANCE_RECORDS_LIST_PATTERN(id)),
        invalidateAnalyze(id),
    ]);

afterEach(async () => {
    if (deviceIds.length > 0) {
        await prisma.attendance.deleteMany({ where: { device_id: { in: deviceIds } } });
        await prisma.attendanceDevice.deleteMany({ where: { id: { in: deviceIds } } });
        deviceIds.length = 0;
    }
    if (employeeId) {
        await resetCaches(employeeId);
        employeeId = null;
    }
});

describe('attendance list carries the selected device summary', () => {
    it("includes only that device's averages, identical to what Performance reads", async () => {
        const [emp] = await pickEmployees(1);
        employeeId = emp!.id;
        const a = await createDevice('A');
        const b = await createDevice('B');

        await prisma.attendance.createMany({
            data: [
                ...['10', '11', '12'].flatMap((day) => [
                    punch(emp!.id, a.id, day, 'IN', 9 * 60),
                    punch(emp!.id, a.id, day, 'OUT', 13 * 60),
                    punch(emp!.id, a.id, day, 'IN', 14 * 60),
                    punch(emp!.id, a.id, day, 'OUT', 18 * 60),
                ]),
                punch(emp!.id, b.id, '10', 'IN', 10 * 60),
                punch(emp!.id, b.id, '10', 'OUT', 16 * 60),
            ],
        });
        await resetCaches(emp!.id);

        const listA = await listAttendance(emp!.id, { ...range, device_id: a.id });
        const listB = await listAttendance(emp!.id, { ...range, device_id: b.id });

        expect(listA.device.records).toHaveLength(12);
        expect(listA.device).not.toHaveProperty('name');
        expect(listA.device.summary).toEqual({
            avg_check_in_time: '09:00',
            avg_check_out_time: '18:00',
            avg_work_duration: 480,
            avg_break_duration: 60,
        });
        expect(listB.device.records).toHaveLength(2);
        expect(listB.device.summary).toEqual({
            avg_check_in_time: '10:00',
            avg_check_out_time: '16:00',
            avg_work_duration: 360,
            avg_break_duration: 0,
        });

        const all = await summarizeAttendance(emp!.id, range);
        expect(listA.device.summary).toEqual(all.devices.find((d) => d.id === a.id)?.summary);
        expect(listB.device.summary).toEqual(all.devices.find((d) => d.id === b.id)?.summary);
    });

    it('queries by device id only, without the scoped and all-device cache entries colliding', async () => {
        const [emp] = await pickEmployees(1);
        employeeId = emp!.id;
        const a = await createDevice('A');
        const b = await createDevice('B');
        await prisma.attendance.createMany({
            data: [
                punch(emp!.id, a.id, '10', 'IN', 9 * 60),
                punch(emp!.id, a.id, '10', 'OUT', 18 * 60),
                punch(emp!.id, b.id, '10', 'IN', 10 * 60),
                punch(emp!.id, b.id, '10', 'OUT', 16 * 60),
            ],
        });
        await resetCaches(emp!.id);

        const scoped = await summarizeAttendance(emp!.id, { ...range, deviceId: a.id });
        expect(scoped.devices.map((d) => d.id)).toEqual([a.id]);

        const all = await summarizeAttendance(emp!.id, range);
        expect(all.devices.map((d) => d.id).sort()).toEqual([a.id, b.id].sort());

        const report = await analyzeEmployee(emp!.id, range);
        expect(report.devices).toEqual(
            all.devices.map(({ name, summary }) =>
                expect.objectContaining({
                    name,
                    avgIn: summary.avg_check_in_time,
                    avgOut: summary.avg_check_out_time,
                    avgWorkingHours: summary.avg_work_duration === null ? null : summary.avg_work_duration / 60,
                    avgBreakHours: summary.avg_break_duration === null ? null : summary.avg_break_duration / 60,
                }),
            ),
        );

        const scopedAgain = await summarizeAttendance(emp!.id, { ...range, deviceId: b.id });
        expect(scopedAgain.devices.map((d) => d.id)).toEqual([b.id]);
    });

    it('has a null summary when the device has no records in the range', async () => {
        const [emp] = await pickEmployees(1);
        employeeId = emp!.id;
        const idle = await createDevice('idle');
        await resetCaches(emp!.id);

        const list = await listAttendance(emp!.id, { ...range, device_id: idle.id });

        expect(list.device.records).toEqual([]);
        expect(list.device.summary).toBeNull();
    });
});

it('scores range totals once and uses second-precise checks for each device and day', async () => {
    const scope = createScope();
    const employee = await createEmployee(scope, 'Daily scoring');
    const doer = await createEmployee(scope, 'Daily scoring other doer');
    const a = await createDevice('daily scores A');
    const b = await createDevice('daily scores B');
    const planned = new Date('2031-03-10T00:00:00Z');
    const next = new Date('2031-03-11T00:00:00Z');
    try {
        await prisma.employee.update({
            where: { id: employee.id },
            data: { start_time: '09:00', working_hours: 8, break_duration: 60 },
        });
        await prisma.checklistTask.createMany({
            data: [
                {
                    assigner_id: employee.id,
                    doer_id: employee.id,
                    name: 'Finished on time',
                    planned_at: planned,
                    completed_at: planned,
                },
                {
                    assigner_id: employee.id,
                    doer_id: employee.id,
                    name: 'Finished late',
                    planned_at: next,
                    completed_at: new Date('2031-03-12'),
                },
                { assigner_id: employee.id, doer_id: employee.id, name: 'Still pending', planned_at: next },
                {
                    assigner_id: employee.id,
                    doer_id: doer.id,
                    name: 'Delegation done',
                    planned_at: next,
                    completed_at: next,
                },
            ],
        });
        const latePunch = punch(employee.id, a.id, '11', 'IN', 540);
        latePunch.checked_at.setUTCSeconds(1);
        await prisma.attendance.createMany({
            data: [
                punch(employee.id, a.id, '10', 'IN', 540),
                punch(employee.id, a.id, '10', 'OUT', 1020),
                latePunch,
                punch(employee.id, a.id, '11', 'OUT', 1021),
                punch(employee.id, b.id, '10', 'IN', 540),
                punch(employee.id, b.id, '10', 'OUT', 1020),
            ],
        });
        const report = await analyzeEmployee(employee.id, { from: new Date('2031-03-09T18:30Z'), to: next });
        expect(report.range).toEqual({ from: '2031-03-10', to: '2031-03-11', days: 2 });
        expect(report.received).toMatchObject({ total: 3, completed: 1, delayed: 1, pending: 1 });
        expect(report.received.score).toBeCloseTo(-125 / 3);
        expect(report.delegated.score).toBe(0);
        expect(report.devices.find(({ name }) => name === a.name)?.score).toBeCloseTo(-100 / 6);
        expect(report.devices.find(({ name }) => name === b.name)?.score).toBe(-50);
        expect(report.grade).toBe('B+');
    } finally {
        await prisma.attendance.deleteMany({ where: { employee_id: employee.id } });
        await prisma.checklistTask.deleteMany({ where: { assigner_id: employee.id } });
        await invalidateAnalyze(employee.id);
        await scope.cleanup();
    }
});
