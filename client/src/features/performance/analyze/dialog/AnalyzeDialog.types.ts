import type { Dayjs } from 'dayjs';
import type { Employee } from 'providers/EmployeeProvider';
import type { RangeOption } from 'features/performance/analyze/utility/ranges';

export interface AnalyzeDialogProps {
    isOpen: boolean;
    employeeOptions: Employee[];
    initial: {
        employee: Employee | null;
        range: RangeOption;
        date: Dayjs;
    };
    canChangeEmployee?: boolean;
    onApply: (employee: Employee | null, range: RangeOption, date: Dayjs) => void;
    onCancel: () => void;
}
