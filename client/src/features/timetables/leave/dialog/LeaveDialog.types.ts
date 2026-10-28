import type { Dayjs } from 'dayjs';
import type { Employee } from 'providers/EmployeeProvider';
import type { EmployeeLeave, LeaveItem } from 'features/timetables/shared/utility/types';

export type LeaveStatus = 'HALF_DAY' | 'LEAVE' | 'ON_DUTY';

export interface LeaveRow {
    date: Dayjs | null;
    status: LeaveStatus;
}

export interface LeaveSnapshot {
    employee_id: string | null;
    note: string;
    rows: Array<{ dateStr: string | null; status: LeaveStatus }>;
}

export interface LeaveFormData {
    employee_id: string;
    note: string;
    rows: { date: string; status: LeaveStatus }[];
}

export interface LeaveDialogProps {
    isOpen: boolean;
    title?: string;
    employees: Employee[];
    existingLeaves: LeaveItem[];
    initialData?: LeaveFormData;
    singleRow?: boolean;
    forceEnable?: boolean;
    lockEmployee?: boolean;
    defaultEmployeeId?: string;
    closedWeekdays?: Set<number>;
    closedDates?: Set<string>;
    serverFieldErrors?: Record<string, string[]>;
    onAdd: (leaves: EmployeeLeave[]) => void;
    onCancel: () => void;
}
