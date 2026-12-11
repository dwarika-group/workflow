import { toZonedDateKey } from 'util/timezone.util';

export const SERIAL_LIMIT_MESSAGE = 'Form has reached its serial number limit.';
export const DATE_LIMIT_MESSAGE = 'Form date limit has passed.';

export function formResponseLimitMessage(
    settings: { serial_number_limit?: number | null; date_limit?: string | null } | null,
    nextSerial: number,
    today = toZonedDateKey(new Date()),
): string | undefined {
    if (settings?.date_limit && today > settings.date_limit) return DATE_LIMIT_MESSAGE;
    if (settings?.serial_number_limit != null && nextSerial > settings.serial_number_limit) return SERIAL_LIMIT_MESSAGE;
    return undefined;
}
