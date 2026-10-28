import type { Employee } from 'providers/EmployeeProvider';
import type { Frequency } from 'components';

export interface BroadcastDialogPayload {
    recipients: Employee[];
    cc_family: boolean;
    content: string;
    scheduled_at?: { date: string; time: string };
    frequency?: Frequency;
}

export interface BroadcastViewRecord {
    message: string;
    recipients: string[];
    cc_family: boolean;
    scheduled_at?: string;
    executed_at?: string;
    is_scheduled: boolean;
    frequency?: Frequency;
}

export interface BroadcastDialogProps {
    isOpen: boolean;
    mode?: 'compose' | 'view';
    viewRecord?: BroadcastViewRecord;
    initialData?: BroadcastDialogPayload;
    serverFieldErrors?: Record<string, string[]>;
    onSend: (payload: BroadcastDialogPayload) => void;
    onCancel: () => void;
}
