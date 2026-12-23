import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { AttendanceDevice, StoredDeviceScreensaver } from 'features/attendance/shared/service/AttendanceService';

export const DEVICES_STORE: IndexedDbStore = 'ListAttendanceDevices';

export const updateDevices = (ownerId: string, update: (devices: AttendanceDevice[]) => AttendanceDevice[]) =>
    updateStoredList<AttendanceDevice>(ownerId, DEVICES_STORE, update);

export const DEVICE_SCREENSAVERS_STORE: IndexedDbStore = 'ListAttendanceScreensavers';

export const updateDeviceScreensavers = (
    ownerId: string,
    update: (screensavers: StoredDeviceScreensaver[]) => StoredDeviceScreensaver[],
) => updateStoredList<StoredDeviceScreensaver>(ownerId, DEVICE_SCREENSAVERS_STORE, update);

export const replaceDeviceScreensavers = (
    list: readonly StoredDeviceScreensaver[],
    deviceId: string,
    screensavers: readonly StoredDeviceScreensaver[],
): StoredDeviceScreensaver[] => [...list.filter((item) => item.device_id !== deviceId), ...screensavers];

export const upsertDeviceScreensaver = (
    list: readonly StoredDeviceScreensaver[],
    screensaver: StoredDeviceScreensaver,
): StoredDeviceScreensaver[] =>
    list.some(({ id }) => id === screensaver.id)
        ? list.map((item) => (item.id === screensaver.id ? screensaver : item))
        : [...list, screensaver];
