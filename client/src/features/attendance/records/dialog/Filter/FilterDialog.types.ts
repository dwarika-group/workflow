import type { Employee } from 'providers/EmployeeProvider';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface FilterValues {
    employee: Employee | null;
    device: AttendanceDevice | null;
    month: number;
    year: number;
}

export interface FilterDialogProps {
    isOpen: boolean;
    initial: FilterValues;
    canChangeEmployee: boolean;
    employeeOptions: Employee[];
    deviceOptions: AttendanceDevice[];
    onApply: (values: FilterValues) => void;
    onCancel: () => void;
}
