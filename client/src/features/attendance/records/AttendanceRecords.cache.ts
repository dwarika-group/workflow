import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { AttendanceMonth } from 'features/attendance/shared/service/AttendanceService';

export const ATTENDANCE_RECORDS_STORE: IndexedDbStore = 'ListAttendanceRecords';

export interface StoredAttendanceMonth extends AttendanceMonth {
    id: string;
}

export const attendanceMonthId = (employeeId: string, deviceId: string, month: number, year: number): string =>
    `${employeeId}:${deviceId}:${month}:${year}`;

export const updateAttendanceMonths = (
    ownerId: string,
    update: (months: StoredAttendanceMonth[]) => StoredAttendanceMonth[],
): Promise<void> => updateStoredList<StoredAttendanceMonth>(ownerId, ATTENDANCE_RECORDS_STORE, update);

export const storeAttendanceMonth = (ownerId: string, id: string, { rows, averages }: AttendanceMonth) =>
    updateAttendanceMonths(ownerId, (months) => [...months.filter((month) => month.id !== id), { id, rows, averages }]);
