import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceItemRecordProps {
    items: AttendanceDevice[];
    resetKey: string;
    serverPage?: { hasNextPage: boolean; onLoadMore: () => void };
    hasFab?: boolean;
    pendingIds?: Set<string>;
    onEdit: (id: string) => Promise<void>;
    onRemove: (id: string) => Promise<void>;
}
