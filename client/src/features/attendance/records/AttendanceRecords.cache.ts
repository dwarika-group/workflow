import { getRecord, putRecord, deleteRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { AttendanceMonth, AttendanceAverages } from 'features/attendance/shared/service/AttendanceService';

const RECORDS_STORE: IndexedDbStore = 'DataAttendanceRecords';

interface AttendanceMonthRecord {
    id: string;
    rows: AttendanceMonth['rows'];
    averages?: AttendanceAverages | null;
    created_at: number;
    updated_at: number;
}

const monthKey = (targetEmployeeId: string, deviceId: string, month: number, year: number): string =>
    `${targetEmployeeId}:${deviceId}:${month}:${year}`;

export async function getCachedAttendanceMonth(
    ownerId: string,
    targetEmployeeId: string,
    deviceId: string,
    month: number,
    year: number,
): Promise<AttendanceMonth | undefined> {
    const record = await getRecord<AttendanceMonthRecord>(
        ownerId,
        RECORDS_STORE,
        monthKey(targetEmployeeId, deviceId, month, year),
    );
    return record && { rows: record.rows, averages: record.averages ?? null };
}

export async function cacheAttendanceMonth(
    ownerId: string,
    targetEmployeeId: string,
    deviceId: string,
    month: number,
    year: number,
    data: AttendanceMonth,
): Promise<void> {
    await putRecord<AttendanceMonthRecord>(ownerId, RECORDS_STORE, {
        id: monthKey(targetEmployeeId, deviceId, month, year),
        rows: data.rows,
        averages: data.averages,
    });
}

export async function removeCachedAttendanceMonth(
    ownerId: string,
    targetEmployeeId: string,
    deviceId: string,
    month: number,
    year: number,
): Promise<void> {
    await deleteRecords(ownerId, RECORDS_STORE, [monthKey(targetEmployeeId, deviceId, month, year)]);
}
