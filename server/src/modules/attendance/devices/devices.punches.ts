import { prisma } from 'config/database.config';
import { naiveLocalToUTC } from 'util/timezone.util';
import { LIST_SELECT } from 'modules/attendance/records/records.constants';
import { invalidateEmployeesAttendance } from 'modules/attendance/records/records.service';
import { shapeAttendance } from 'modules/attendance/records/records.view';
import type { ShapedAttendance } from 'modules/attendance/records/records.types';
import type { PunchEntry } from './devices.validation';
import type { ShapedDevice } from './devices.types';

export interface RejectedPunch {
    index: number;
    message: string;
}

export interface PunchResult {
    accepted: number[];
    rejected: RejectedPunch[];
    records: ShapedAttendance[];
}

export interface TimedPunch {
    employee_id: string;
    status: PunchEntry['status'];
    checked_at: Date;
}

export const firstPunchIndexes = (punches: readonly TimedPunch[]): number[] => {
    const firstByKey = new Map<string, number>();
    return punches.map((punch, index) => {
        const key = `${punch.employee_id}:${punch.status}:${punch.checked_at.getTime()}`;
        if (!firstByKey.has(key)) firstByKey.set(key, index);
        return firstByKey.get(key)!;
    });
};

export const punchRejection = (employee: { deleted_at: Date | null } | undefined): string | null => {
    if (!employee) return 'Employee no longer exists.';
    return employee.deleted_at ? 'Employee account is deactivated.' : null;
};

export const recordDevicePunches = async (
    device: Pick<ShapedDevice, 'id' | 'timezone'>,
    entries: readonly PunchEntry[],
): Promise<PunchResult> => {
    const punches: TimedPunch[] = entries.map(({ employee_id, status, checked_at }) => ({
        employee_id,
        status,
        checked_at: naiveLocalToUTC(checked_at, device.timezone),
    }));
    const firstIndexes = firstPunchIndexes(punches);
    const employees = await prisma.employee.findMany({
        where: { id: { in: [...new Set(punches.map(({ employee_id }) => employee_id))] } },
        select: { id: true, deleted_at: true },
    });
    const employeeById = new Map(employees.map((employee) => [employee.id, employee]));

    const accepted: number[] = [];
    const rejected: RejectedPunch[] = [];
    const fresh: TimedPunch[] = [];
    punches.forEach((punch, index) => {
        const message = punchRejection(employeeById.get(punch.employee_id));
        if (message) {
            rejected.push({ index, message });
            return;
        }
        accepted.push(index);
        if (firstIndexes[index] === index) fresh.push(punch);
    });

    const rows = fresh.length
        ? await prisma.attendance.createManyAndReturn({
              data: fresh
                  .map((punch) => ({ ...punch, device_id: device.id }))
                  .sort((a, b) => a.checked_at.getTime() - b.checked_at.getTime()),
              select: LIST_SELECT,
              skipDuplicates: true,
          })
        : [];

    if (rows.length) await invalidateEmployeesAttendance([...new Set(rows.map(({ employee_id }) => employee_id))]);

    return { accepted, rejected, records: rows.map(shapeAttendance) };
};
