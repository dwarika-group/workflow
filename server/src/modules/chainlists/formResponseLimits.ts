import { toZonedDateKey } from 'util/timezone.util';

export const SERIAL_LIMIT_MESSAGE = 'Form has reached its serial number limit.';
export const DEADLINE_MESSAGE = 'Form response deadline has passed.';

export function formResponseLimitMessage(
    settings: { serial_number_limit?: number | null; response_deadline?: string | null } | null,
    nextSerial: number,
    today = toZonedDateKey(new Date()),
): string | undefined {
    if (settings?.response_deadline && today > settings.response_deadline) return DEADLINE_MESSAGE;
    if (settings?.serial_number_limit != null && nextSerial > settings.serial_number_limit) return SERIAL_LIMIT_MESSAGE;
    return undefined;
}
