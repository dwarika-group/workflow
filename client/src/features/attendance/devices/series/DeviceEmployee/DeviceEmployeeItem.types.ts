import type { Employee } from 'providers/EmployeeProvider';

export interface DeviceEmployeeItemProps {
    employeeId: string;
    emp: Employee | undefined;
    avatarSrc: string | undefined;
    isDeleting: boolean;
    disabled: boolean;
    onDelete: (id: string) => void;
}
