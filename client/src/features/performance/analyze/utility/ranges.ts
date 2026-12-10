import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import type { RangeValue } from 'features/performance/shared/service/PerformanceService';

export type { RangeValue };

export const RANGE_OPTIONS = [
    { value: 'WEEKLY' as RangeValue, label: 'Weekly' },
    { value: 'FORTNIGHTLY' as RangeValue, label: 'Fortnightly' },
    { value: 'MONTHLY' as RangeValue, label: 'Monthly' },
    { value: 'QUARTERLY' as RangeValue, label: 'Quarterly' },
    { value: 'SEMIANNUALLY' as RangeValue, label: 'Semiannually' },
    { value: 'ANNUALLY' as RangeValue, label: 'Annually' },
];

export type RangeOption = (typeof RANGE_OPTIONS)[number];

const QUARTERLY_MONTHS = new Set([0, 3, 6, 9]);
const SEMIANNUAL_MONTHS = new Set([0, 6]);
export const HIDE_OUTSIDE_MONTH_RANGES = new Set<RangeValue>(['QUARTERLY', 'SEMIANNUALLY', 'ANNUALLY']);

export function buildShouldDisableDate(range: RangeValue) {
    return (date: Dayjs): boolean => {
        const d = date.date();
        const m = date.month();
        const dow = date.day();
        switch (range) {
            case 'WEEKLY':
                return dow !== 1;
            case 'FORTNIGHTLY':
                return d !== 1 && d !== 16;
            case 'MONTHLY':
                return d !== 1;
            case 'QUARTERLY':
                return d !== 1 || !QUARTERLY_MONTHS.has(m);
            case 'SEMIANNUALLY':
                return d !== 1 || !SEMIANNUAL_MONTHS.has(m);
            case 'ANNUALLY':
                return d !== 1 || m !== 0;
        }
    };
}

export function buildShouldDisableMonth(range: RangeValue) {
    return (date: Dayjs): boolean => {
        const m = date.month();
        switch (range) {
            case 'QUARTERLY':
                return !QUARTERLY_MONTHS.has(m);
            case 'SEMIANNUALLY':
                return !SEMIANNUAL_MONTHS.has(m);
            case 'ANNUALLY':
                return m !== 0;
            default:
                return false;
        }
    };
}

export function getDefaultDate(range: RangeValue): Dayjs {
    const today = dayjs();
    switch (range) {
        case 'WEEKLY': {
            const dow = today.day() === 0 ? 7 : today.day();
            return today
                .subtract(dow - 1, 'day')
                .startOf('day')
                .subtract(7, 'day');
        }
        case 'FORTNIGHTLY': {
            if (today.date() >= 16) return today.startOf('month');
            return today.subtract(1, 'month').date(16).startOf('day');
        }
        case 'MONTHLY':
            return today.subtract(1, 'month').startOf('month');
        case 'QUARTERLY': {
            const qStart = Math.floor(today.month() / 3) * 3;
            return today.startOf('month').month(qStart).subtract(3, 'month');
        }
        case 'SEMIANNUALLY': {
            const halfStartMonth = today.month() >= 6 ? 6 : 0;
            return today.startOf('month').month(halfStartMonth).subtract(6, 'month');
        }
        case 'ANNUALLY':
            return today.startOf('year').subtract(1, 'year');
    }
}

export function computeEndDate(range: RangeValue, start: ReturnType<typeof dayjs>): ReturnType<typeof dayjs> {
    switch (range) {
        case 'WEEKLY':
            return start.add(6, 'day');
        case 'FORTNIGHTLY':
            return start.date() === 1 ? start.date(15) : start.endOf('month').startOf('day');
        case 'MONTHLY':
            return start.endOf('month').startOf('day');
        case 'QUARTERLY':
            return start.add(3, 'month').subtract(1, 'day');
        case 'SEMIANNUALLY':
            return start.add(6, 'month').subtract(1, 'day');
        case 'ANNUALLY':
            return start.add(1, 'year').subtract(1, 'day');
    }
}
