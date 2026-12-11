import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type { SearchFilters } from 'providers/LayoutProvider';
import { matchesSearch } from 'utils/searchKeywords';
import dayjs from 'utils/dayjs';
import type { Employee } from 'providers/EmployeeProvider';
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

export function matchesBroadcast(
    item: BroadcastItemData,
    keywords: readonly string[],
    getEmployeeById: (id: string) => Employee | undefined,
): boolean {
    const author = getEmployeeById(item.employee_id);
    const { broadcast } = item;
    const dates = [broadcast.created_at, broadcast.scheduled_at, broadcast.executed_at].map(
        (date) => date && dayjs(date).format('dddd MMMM D YYYY M MM'),
    );
    const recipients = broadcast.recipient_ids.flatMap((id) => {
        const employee = getEmployeeById(id);
        return employee ? [employee.name, employee.designation, employee.department] : [];
    });
    return matchesSearch(
        keywords,
        broadcast.message,
        author?.name,
        author?.designation,
        author?.department,
        author?.phone,
        author?.email,
        ...dates,
        ...recipients,
    );
}

export function orderBroadcasts(items: BroadcastItemData[], { order }: SearchFilters): BroadcastItemData[] {
    const byId = new Map(items.map((item) => [item.id, item]));
    const date = ({ broadcast }: BroadcastItemData) =>
        Date.parse(broadcast.executed_at ?? broadcast.scheduled_at ?? broadcast.created_at);
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...byId.values()].sort((a, b) => direction * (date(a) - date(b) || a.id.localeCompare(b.id)));
}
