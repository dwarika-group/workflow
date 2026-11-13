import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceItemRecordProps {
    items: AttendanceDevice[];
    hasFab?: boolean;
    pendingIds?: Set<string>;
    onEdit: (id: string) => Promise<void>;
    onEmployees: (id: string) => Promise<void>;
    onRepair: (id: string) => Promise<void>;
    onDebug: (id: string) => Promise<void>;
    onRestore: (id: string) => Promise<void>;
    onRemove: (id: string) => Promise<void>;
}
