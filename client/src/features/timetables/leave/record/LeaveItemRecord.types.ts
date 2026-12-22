import type { LeaveItem } from 'features/timetables/shared/utility/types';

export interface LeaveItemRecordProps {
    items: LeaveItem[];
    canWrite: boolean;
    resetKey?: string;
    ownEmployeeId?: string;
    writeLocked?: boolean;
    onModify: (id: string) => void;
    onRemove: (id: string) => void;
    pendingAddIds?: Set<string>;
    pendingWithdrawIds?: Set<string>;
}
