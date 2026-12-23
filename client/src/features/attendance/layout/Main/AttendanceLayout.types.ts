import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type { DeviceInitialForm } from 'features/attendance/devices/dialog/Device';

export interface DeviceDialogInstance {
    mode: 'create' | 'edit';
    item?: AttendanceDevice;
    createData?: DeviceInitialForm | null;
    forceEnable?: boolean;
    pendingScreensaverFiles?: Record<number, File>;
    serverErrors?: Record<string, string[]>;
}
