import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type { SearchFilters } from 'providers/LayoutProvider';
import ScheduleIcon from '@mui/icons-material/ScheduleTwoTone';
import SendIcon from '@mui/icons-material/SendTwoTone';

export const TABS = [
    { id: 'SCHEDULED', label: 'Scheduled', icon: ScheduleIcon },
    { id: 'SENT', label: 'Sent', icon: SendIcon },
] as const;

export type BroadcastTabId = (typeof TABS)[number]['id'];

export const API_TAB_KEY: Record<BroadcastTabId, 'scheduled' | 'sent'> = {
    SCHEDULED: 'scheduled',
    SENT: 'sent',
};

export const matchesBroadcastYear = (item: BroadcastItemData, year: number): boolean =>
    !year || new Date(item.broadcast.created_at).getUTCFullYear() === year;

export function orderBroadcasts(items: BroadcastItemData[], { order, year }: SearchFilters): BroadcastItemData[] {
    const byId = new Map(items.filter((item) => matchesBroadcastYear(item, year)).map((item) => [item.id, item]));
    const date = ({ broadcast }: BroadcastItemData) =>
        Date.parse(broadcast.executed_at ?? broadcast.scheduled_at ?? broadcast.created_at);
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...byId.values()].sort((a, b) => direction * (date(a) - date(b) || a.id.localeCompare(b.id)));
}
