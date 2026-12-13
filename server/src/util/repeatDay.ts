export type Frequency = 'DAILY' | 'WEEKLY' | 'FORTNIGHTLY' | 'MONTHLY' | 'QUARTERLY' | 'SEMIANNUALLY' | 'ANNUALLY';

export const FREQUENCY_LABEL: Record<Frequency, string> = {
    DAILY: 'Daily',
    WEEKLY: 'Weekly',
    FORTNIGHTLY: 'Fortnightly',
    MONTHLY: 'Monthly',
    QUARTERLY: 'Quarterly',
    SEMIANNUALLY: 'Semiannually',
    ANNUALLY: 'Annually',
};

const MONTH_INTERVALS = { MONTHLY: 1, QUARTERLY: 3, SEMIANNUALLY: 6, ANNUALLY: 12 };

export const advanceRepeatDay = (current: Date, frequency: Frequency, startDay: number): void => {
    switch (frequency) {
        case 'DAILY':
            current.setUTCDate(current.getUTCDate() + 1);
            break;
        case 'WEEKLY':
            current.setUTCDate(current.getUTCDate() + 7);
            break;
        case 'FORTNIGHTLY':
            current.setUTCDate(current.getUTCDate() + 14);
            break;
        default:
            current.setUTCMonth(current.getUTCMonth() + MONTH_INTERVALS[frequency] + 1, 0);
            current.setUTCDate(Math.min(startDay, current.getUTCDate()));
            break;
    }
};
