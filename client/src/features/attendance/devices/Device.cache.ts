import { createEntityCache } from 'services/entityCache';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

type DeviceRecord = Omit<AttendanceDevice, 'created_at'> & {
    device_created_at?: string;
    created_at: number;
    updated_at: number;
};

const deviceCache = createEntityCache<AttendanceDevice, DeviceRecord>({
    store: 'DataAttendanceDevices',
    toRecord: (device) => {
        const { created_at, ...rest } = device;
        return { ...rest, device_created_at: created_at };
    },
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, device_created_at, ...device }) =>
        ({ ...device, created_at: device_created_at }) as AttendanceDevice,
});

export const getCachedDevices = deviceCache.getAll;
export const cacheDevices = deviceCache.cacheAll;
export const cacheDevice = deviceCache.cacheOne;
export const removeCachedDevice = deviceCache.remove;
export const reconcileCachedDevices = deviceCache.reconcile;
