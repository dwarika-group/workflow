export type TaskPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export interface UnplannedTaskData {
    kind: 'unplanned';
    id: string;
    name: string;
    remarks?: string | null;
    priority: TaskPriority;
    planned_at: string;
    completed_at: string | null;
    verified_at: string | null;
    assigner_id: string;
    doer_id: string;
}

export interface DelegatedTaskData {
    kind: 'delegated';
    id: string;
    name: string;
    remarks?: string | null;
    priority: TaskPriority;
    planned_at: string;
    completed_at: string | null;
    verified_at: string | null;
    doer_id: string;
}

export interface RepeatingTaskData {
    kind: 'repeating';
    id: string;
    repeating_id: string;
    doer_id: string;
    name: string;
    remarks?: string | null;
    priority: TaskPriority;
    planned_at: string;
    completed_at: string | null;
    verified_at: string | null;
    frequency: 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';
}

export type TaskItemData = UnplannedTaskData | DelegatedTaskData | RepeatingTaskData;

export interface ChecklistItemProps {
    item: TaskItemData;
    isDisabled: boolean;
    isMenuOpen: boolean;
    currentUserId: string;
    index?: number;
    onCheckAction: (id: string) => void;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
