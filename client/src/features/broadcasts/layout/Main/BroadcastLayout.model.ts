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
