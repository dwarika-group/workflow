import dayjs, { isToday } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { isOfficeClosed, isOnLeave, type OfficeCalendarInput } from 'utils/officeCalendar';

export const isEmployeeOffDuty = (
    date: Dayjs | null,
    startTime: string | null | undefined,
    workingHours: number | null | undefined,
): boolean => {
    if (!date || !startTime || workingHours == null) return false;
    if (!isToday(date)) return false;

    const [startHour, startMin] = startTime.split(':').map(Number);
    const startMinutes = startHour * 60 + startMin;
    const endMinutes = startMinutes + workingHours * 60;

    const now = dayjs();
    const nowMinutes = now.hour() * 60 + now.minute();
    return nowMinutes < startMinutes || nowMinutes >= endMinutes;
};

export const RELIGIONS = {
    HINDU: 'Hindu',
    MUSLIM: 'Muslim',
    CHRISTIAN: 'Christian',
    SIKH: 'Sikh',
    BUDDHIST: 'Buddhist',
    JAIN: 'Jain',
    PARSI: 'Parsi',
    JEWISH: 'Jewish',
    BAHAI: "Baha'i",
    SHINTO: 'Shinto',
    TAOIST: 'Taoist',
    CONFUCIAN: 'Confucian',
    PAGAN: 'Pagan',
    RASTAFARIAN: 'Rastafarian',
    SPIRITUAL_NOT_RELIGIOUS: 'Spiritual but not Religious',
    AGNOSTIC: 'Agnostic',
    ATHEIST: 'Atheist',
    NONE: 'Unaffiliated',
    OTHER: 'Other',
} as const;

export function getEmployeeAvailability(
    calendar: OfficeCalendarInput,
    date: Dayjs,
    employee: { id: string; start_time?: string | null; working_hours?: number | null },
    allowOffDuty = false,
) {
    const day = date.toDate();
    const officeClosed = isOfficeClosed(calendar, day);
    const onLeave = isOnLeave(calendar, employee.id, day);
    const offDuty = !allowOffDuty && isEmployeeOffDuty(date, employee.start_time, employee.working_hours);
    return { officeClosed, onLeave, offDuty, unavailable: officeClosed || onLeave || offDuty };
}
