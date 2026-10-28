import type { Employee } from 'providers/EmployeeProvider';

export interface EmployeeItemProps {
    item: Employee;
    is_deleted?: boolean;
    isMenuOpen: boolean;
    index?: number;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
