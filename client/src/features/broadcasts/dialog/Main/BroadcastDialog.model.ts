import { TIMEZONE } from 'utils/dayjs';
import type { SettingDef } from 'components';

export const MIN_CHARS = 50;
export const MAX_CHARS = 1000;

export const TIME_OPTIONS = Array.from({ length: 24 }, (_, h) => {
    const value = h.toString().padStart(2, '0') + ':00';
    return { value, label: `${value} (${TIMEZONE})` };
});

export const BROADCAST_SETTINGS = [
    {
        key: 'sendToEveryone',
        name: 'Send to Everyone',
        description: 'Message all active employees without selecting',
    },
    {
        key: 'scheduleForLater',
        name: 'Schedule for Later',
        description: 'Pick a date and time to send later instead of now',
    },
    {
        key: 'repeat',
        name: 'Repeat Schedule',
        description: 'Send again automatically on a fixed frequency',
    },
    {
        key: 'includeFamily',
        name: 'Send to family members',
        description: "Also message each recipient's family members",
    },
] as const satisfies readonly SettingDef[];

export type BroadcastSettingKey = (typeof BROADCAST_SETTINGS)[number]['key'];
