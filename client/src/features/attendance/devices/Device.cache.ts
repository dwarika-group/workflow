import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export const DEVICES_STORE: IndexedDbStore = 'ListAttendanceDevices';

export const updateDevices = (ownerId: string, update: (devices: AttendanceDevice[]) => AttendanceDevice[]) =>
    updateStoredList<AttendanceDevice>(ownerId, DEVICES_STORE, update);
