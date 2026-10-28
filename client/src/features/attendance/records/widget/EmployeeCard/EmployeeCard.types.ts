import type { Employee } from 'providers/EmployeeProvider';

export interface EmployeeCardProps {
    employee: Employee;
    monthLabel: string;
    onDownload: () => void;
    disabled?: boolean;
    index?: number;
}
