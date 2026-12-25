import type {
    AttendanceDevice,
    AttendanceDeviceStatus,
    DeviceFormData,
} from 'features/attendance/shared/service/AttendanceService';

export type DeviceDialogTab = 'general' | 'pairing' | 'vitals' | 'logcat';

export interface DeviceScreensaverEntry {
    id?: string;
    name: string;
    data?: string | null;
}

export interface DeviceInitialForm {
    deviceName: string;
    status: AttendanceDeviceStatus;
    country: string;
    timezone: string;
    screensavers: DeviceScreensaverEntry[];
}

export interface DeviceScreensaverChanges {
    remove: string[];
    modify: { index: number; data: string; name: string }[];
    create: { index: number; name: string; file: File }[];
}

export interface DeviceSavePayload {
    form: DeviceInitialForm;
    previousScreensavers: DeviceScreensaverEntry[];
    data: DeviceFormData;
    screensaverFiles?: Record<number, File>;
}

export interface DeviceDialogProps {
    isOpen: boolean;
    mode: 'create' | 'edit' | 'view';
    initialData?: AttendanceDevice | null;
    initialCreateData?: DeviceInitialForm | null;
    initialScreensaverFiles?: Record<number, File>;
    forceEnable?: boolean;
    serverFieldErrors?: Record<string, string[]>;
    onConfirm?: (payload: DeviceSavePayload) => void;
    onCancel: () => void;
}
