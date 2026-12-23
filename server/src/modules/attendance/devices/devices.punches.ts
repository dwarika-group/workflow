import { prisma } from 'config/database.config';
import { naiveLocalToUTC } from 'util/timezone.util';
import { LIST_SELECT } from 'modules/attendance/records/records.constants';
import { invalidateEmployeesAttendance } from 'modules/attendance/records/records.service';
import { shapeAttendance } from 'modules/attendance/records/records.view';
import type { ShapedAttendance } from 'modules/attendance/records/records.types';
import type { PunchEntry } from './devices.validation';
import type { ShapedDevice } from './devices.types';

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

export const recordDevicePunches = async (
    device: Pick<ShapedDevice, 'id' | 'timezone'>,
    entries: readonly PunchEntry[],
): Promise<ShapedAttendance[]> => {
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
    const activeIds = new Set(employees.filter(({ deleted_at }) => !deleted_at).map(({ id }) => id));
    const fresh = punches.filter((punch, index) => activeIds.has(punch.employee_id) && firstIndexes[index] === index);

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

    return rows.map(shapeAttendance);
};
