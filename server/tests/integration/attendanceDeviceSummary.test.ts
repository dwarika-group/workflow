import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { dropByPattern } from 'config/cache.config';
import { zonedDateAtMinutes } from 'util/timezone.util';
import { ATTENDANCE_RANGE_PATTERN } from 'modules/attendance/records/records.constants';
import {
    listAttendance,
    summarizeAttendance,
    invalidateEmployeeSummary,
} from 'modules/attendance/records/records.service';
import { analyzeEmployee, invalidateAnalyze } from 'modules/performance/analyze/analyze.service';
import { pickEmployees } from '../fixtures';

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
    Promise.all([invalidateEmployeeSummary(id), dropByPattern(ATTENDANCE_RANGE_PATTERN(id)), invalidateAnalyze(id)]);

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
        expect(report.attendance).toEqual(all.devices);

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
