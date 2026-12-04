import { createEntityCache } from 'services/entityCache';
import type { AttendanceDeviceOption } from 'features/attendance/shared/service/AttendanceService';

type DeviceRecord = AttendanceDeviceOption & { created_at: number; updated_at: number };

const deviceCache = createEntityCache<AttendanceDeviceOption, DeviceRecord>({
    store: 'DataAttendanceDevices',
    toRecord: ({ id, name, timezone }) => ({
        id,
        name,
        timezone,
        // Reconciliation merges records, so clear credentials cached by earlier builds.
        wifi_ssid: undefined,
        wifi_password: undefined,
        mac_address: undefined,
        serial_number: undefined,
        device_created_at: undefined,
    }),
    fromRecord: ({ id, name, timezone }) => ({ id, name, timezone }),
});

export const getCachedDevices = deviceCache.getAll;
export const cacheDevice = deviceCache.cacheOne;
export const removeCachedDevice = deviceCache.remove;
export const reconcileCachedDevices = deviceCache.reconcile;
