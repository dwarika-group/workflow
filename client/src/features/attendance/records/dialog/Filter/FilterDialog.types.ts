import type { Employee } from 'providers/EmployeeProvider';
import type { AttendanceDeviceOption } from 'features/attendance/shared/service/AttendanceService';

export interface FilterValues {
    employee: Employee | null;
    device: AttendanceDeviceOption | null;
    month: number;
    year: number;
}

export interface FilterDialogProps {
    isOpen: boolean;
    initial: FilterValues;
    canChangeEmployee: boolean;
    employeeOptions: Employee[];
    deviceOptions: AttendanceDeviceOption[];
    onApply: (values: FilterValues) => void;
    onCancel: () => void;
}
