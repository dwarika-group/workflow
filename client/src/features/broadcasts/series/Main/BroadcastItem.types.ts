import type { Frequency } from 'components';

interface BroadcastData {
    is_scheduled: boolean;
    scheduled_at?: string;
    executed_at?: string;
    created_at: string;
    message: string;
    recipient_ids: string[];
    cc_family: boolean;
    frequency?: Frequency;
}

export interface BroadcastItemData {
    id: string;
    employee_id: string;
    broadcast: BroadcastData;
}

export interface BroadcastItemProps {
    record: BroadcastItemData;
    isMenuOpen?: boolean;
    index?: number;
    onMenuOpen?: (id: string, anchor: HTMLElement) => void;
}
