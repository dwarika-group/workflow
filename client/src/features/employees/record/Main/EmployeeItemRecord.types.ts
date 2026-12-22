import type { Employee } from 'providers/EmployeeProvider';

export interface EmployeeItemRecordProps {
    items: Employee[];
    paginationResetKey: string;
    is_deleted?: boolean;
    canWrite?: boolean;
    canReadPerformance?: boolean;
    canWritePerformance?: boolean;
    canReadAttendance?: boolean;
    canWriteAttendance?: boolean;
    authEmployeeId?: string;
    onView: (id: string, ready: Promise<void>) => Promise<void>;
    onEdit: (id: string, ready: Promise<void>) => Promise<void>;
    onDelete: (id: string) => void;
    onRestore?: (id: string) => void;
    onPerformance?: (id: string) => void;
    onAttendance?: (id: string) => void;
    pendingAddIds?: Set<string>;
    pendingUpdateIds?: Set<string>;
    pendingDeactivateIds?: Set<string>;
    pendingReactivateIds?: Set<string>;
}
