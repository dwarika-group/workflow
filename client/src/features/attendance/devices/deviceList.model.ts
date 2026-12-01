import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type { DevicePendingChange } from 'features/attendance/devices/dialog/Device';

export const sortDevicesByName = (devices: AttendanceDevice[]): AttendanceDevice[] =>
    [...devices].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

export const withCreatedDevice = (list: AttendanceDevice[], created: AttendanceDevice): AttendanceDevice[] => {
    if (list.some((d) => d.id === created.id)) return list;
    const twin = list.findIndex(
        (d) =>
            isTempDeviceId(d.id) && d.serial_number === created.serial_number && d.mac_address === created.mac_address,
    );
    return twin === -1 ? [...list, created] : list.map((d, i) => (i === twin ? created : d));
};

export const withSavedDevice = (
    list: AttendanceDevice[],
    saved: AttendanceDevice,
    replacingId?: string,
): AttendanceDevice[] => {
    const withoutTemp = replacingId ? list.filter((d) => d.id !== replacingId) : list;
    if (withoutTemp.some((d) => d.id === saved.id)) return withoutTemp.map((d) => (d.id === saved.id ? saved : d));
    const tempIndex = replacingId ? list.findIndex((d) => d.id === replacingId) : -1;
    return tempIndex === -1
        ? [...withoutTemp, saved]
        : [...withoutTemp.slice(0, tempIndex), saved, ...withoutTemp.slice(tempIndex)];
};

export const withPendingDevice = (list: AttendanceDevice[], change: DevicePendingChange): AttendanceDevice[] => {
    if (change.kind === 'drop')
        return list.some((d) => d.id === change.id) ? list.filter((d) => d.id !== change.id) : list;
    const { device } = change;
    if (list.some((d) => d.id === device.id)) return list.map((d) => (d.id === device.id ? device : d));
    return change.kind === 'show' ? [...list, device] : list;
};
