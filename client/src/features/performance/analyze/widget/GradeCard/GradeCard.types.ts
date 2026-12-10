import type { Employee } from 'providers/EmployeeProvider';

export interface GradeCardProps {
    employee: Employee;
    grade?: string;
    rangeLabel?: string;
    startDate?: string;
    endDate?: string;
    index?: number;
}
