import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceDialogProps {
    isOpen: boolean;
    mode: 'create' | 'edit' | 'view';
    initialData?: AttendanceDevice | null;
    initialDevice?: BluetoothDevice | null;
    initialCreateData?: DeviceInitialForm | null;
    serverFieldErrors?: Record<string, string[]>;
    onSave?: (device: AttendanceDevice, replacingId?: string) => void;
    onPending?: (change: DevicePendingChange) => void;
    onCancel: () => void;
    onRestore?: (payload: DeviceInitialForm) => void;
    onRestoreEdit?: (device: AttendanceDevice, payload: DeviceInitialForm) => void;
    onSaveFailure?: (err: unknown) => void;
}

export interface DeviceInitialForm {
    deviceName: string;
    wifiSsid: string;
    wifiPassword: string;
    country_code: string;
}

export type DevicePendingChange =
    | { kind: 'show'; device: AttendanceDevice }
    | { kind: 'restore'; device: AttendanceDevice }
    | { kind: 'drop'; id: string };
