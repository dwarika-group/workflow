import type { AttendanceDevice, DeviceFormData } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceInitialForm {
    deviceName: string;
    country: string;
    timezone: string;
}

export interface DeviceSavePayload {
    form: DeviceInitialForm;
    data: DeviceFormData;
}

export interface DeviceDialogProps {
    isOpen: boolean;
    mode: 'create' | 'edit' | 'view';
    initialData?: AttendanceDevice | null;
    initialCreateData?: DeviceInitialForm | null;
    serverFieldErrors?: Record<string, string[]>;
    onConfirm?: (payload: DeviceSavePayload) => void;
    onCancel: () => void;
}
