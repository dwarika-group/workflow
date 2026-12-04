import type { Dayjs } from 'dayjs';
import type { Employee } from 'providers/EmployeeProvider';

interface TextData {
    title: string;
}

export type TaskPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface TaskInput {
    text: string;
    priority: TaskPriority;
}

export interface TaskData {
    doer: Employee[];
    frequency: 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY' | null;
    tasks: TaskInput[];
    date: Dayjs | null;
}

export interface TaskProps {
    isOpen: boolean;
    typeId: number;
    textData: TextData;
    initialData?: TaskData;
    serverFieldErrors?: Record<string, string[]>;
    onConfirm: (data: TaskData) => void | Promise<void>;
    onCancel: () => void;
}

export interface InitialForm {
    inputs: TaskInput[];
    doerIds: string[];
    frequency: string;
    dateStr: string | null;
}
