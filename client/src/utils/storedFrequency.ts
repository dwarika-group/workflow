export const LEGACY_SEMIANNUAL_FREQUENCY = 'HALF_YEARLY';
export const SEMIANNUAL_FREQUENCY = 'SEMIANNUALLY';

export const normalizeStoredFrequency = (frequency: string): string =>
    frequency === LEGACY_SEMIANNUAL_FREQUENCY ? SEMIANNUAL_FREQUENCY : frequency;

export function normalizeStoredFrequencyRecord<T>(record: T): T {
    if (
        typeof record === 'object' &&
        record !== null &&
        'frequency' in record &&
        record.frequency === LEGACY_SEMIANNUAL_FREQUENCY
    ) {
        return { ...record, frequency: SEMIANNUAL_FREQUENCY };
    }
    return record;
}
