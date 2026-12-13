export type DurationUnit = 'MINUTES' | 'HOURS' | 'DAYS' | 'MONTHS';

export const UNIT_OPTIONS: { value: DurationUnit; label: string }[] = [
    { value: 'MINUTES', label: 'Minutes' },
    { value: 'HOURS', label: 'Hours' },
    { value: 'DAYS', label: 'Days' },
    { value: 'MONTHS', label: 'Months' },
];

const UNIT_NOUN: Record<DurationUnit, { singular: string; plural: string }> = {
    MINUTES: { singular: 'minute', plural: 'minutes' },
    HOURS: { singular: 'hour', plural: 'hours' },
    DAYS: { singular: 'day', plural: 'days' },
    MONTHS: { singular: 'month', plural: 'months' },
};

const UNIT_IN_MINUTES: Record<DurationUnit, number> = {
    MINUTES: 1,
    HOURS: 60,
    DAYS: 1440,
    MONTHS: 1440 * 30,
};

export const UNIT_MAX_VALUE: Record<DurationUnit, number> = {
    MINUTES: 59,
    HOURS: 23,
    DAYS: 29,
    MONTHS: 12,
};

const formatUnitValue = (unit: DurationUnit, value: number) => {
    const { singular, plural } = UNIT_NOUN[unit];
    return `${value} ${value === 1 ? singular : plural}`;
};

const buildValueOptions = (unit: DurationUnit) =>
    Array.from({ length: UNIT_MAX_VALUE[unit] }, (_, i) => {
        const value = i + 1;
        return { value, label: formatUnitValue(unit, value) };
    });

export const VALUE_OPTIONS: Record<DurationUnit, { value: number; label: string }[]> = {
    MINUTES: buildValueOptions('MINUTES'),
    HOURS: buildValueOptions('HOURS'),
    DAYS: buildValueOptions('DAYS'),
    MONTHS: buildValueOptions('MONTHS'),
};

export const toMinutes = (unit: DurationUnit, value: number) => value * UNIT_IN_MINUTES[unit];

export const fromMinutes = (minutes: number): { unit: DurationUnit; value: number } => {
    if (minutes % UNIT_IN_MINUTES.MONTHS === 0 && minutes / UNIT_IN_MINUTES.MONTHS <= UNIT_MAX_VALUE.MONTHS) {
        return { unit: 'MONTHS', value: minutes / UNIT_IN_MINUTES.MONTHS };
    }
    if (minutes % UNIT_IN_MINUTES.DAYS === 0 && minutes / UNIT_IN_MINUTES.DAYS <= UNIT_MAX_VALUE.DAYS) {
        return { unit: 'DAYS', value: minutes / UNIT_IN_MINUTES.DAYS };
    }
    if (minutes % UNIT_IN_MINUTES.HOURS === 0 && minutes / UNIT_IN_MINUTES.HOURS <= UNIT_MAX_VALUE.HOURS) {
        return { unit: 'HOURS', value: minutes / UNIT_IN_MINUTES.HOURS };
    }
    return { unit: 'MINUTES', value: Math.min(minutes, UNIT_MAX_VALUE.MINUTES) };
};

export const formatDuration = (minutes: number): string => {
    const hours = Math.floor(minutes / UNIT_IN_MINUTES.HOURS);
    const remMinutes = minutes % UNIT_IN_MINUTES.HOURS;

    if (hours === 0) return formatUnitValue('MINUTES', remMinutes);
    if (remMinutes !== 0) return `${formatUnitValue('HOURS', hours)} ${formatUnitValue('MINUTES', remMinutes)}`;

    const hoursPerDay = UNIT_IN_MINUTES.DAYS / UNIT_IN_MINUTES.HOURS;
    const days = Math.floor(hours / hoursPerDay);
    const remHours = hours % hoursPerDay;

    if (days === 0) return formatUnitValue('HOURS', hours);
    if (remHours !== 0) return `${formatUnitValue('DAYS', days)} ${formatUnitValue('HOURS', remHours)}`;

    const daysPerMonth = UNIT_IN_MINUTES.MONTHS / UNIT_IN_MINUTES.DAYS;
    const months = Math.floor(days / daysPerMonth);
    const remDays = days % daysPerMonth;

    if (months === 0) return formatUnitValue('DAYS', days);
    if (remDays !== 0) return `${formatUnitValue('MONTHS', months)} ${formatUnitValue('DAYS', remDays)}`;

    return formatUnitValue('MONTHS', months);
};
