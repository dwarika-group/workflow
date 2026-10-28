import { TIMEZONE } from 'utils/dayjs';

export const NAME_MIN_CHARS = 5;
export const NAME_MAX_CHARS = 100;

export const TIME_OPTIONS = Array.from({ length: 24 }, (_, h) => {
    const value = h.toString().padStart(2, '0') + ':00';
    return { value, label: `${value} (${TIMEZONE})` };
});
