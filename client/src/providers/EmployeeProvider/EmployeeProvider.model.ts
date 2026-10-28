import dayjs, { isToday } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';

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

export const DEPARTMENTS = {
    ADMINISTRATION: 'Administration',
    CUSTOMER_SUPPORT: 'Customer Support',
    DESIGN: 'Design',
    ENGINEERING: 'Engineering',
    FINANCE: 'Finance',
    HUMAN_RESOURCES: 'Human Resources',
    INFORMATION_TECHNOLOGY: 'Information Technology',
    LEGAL: 'Legal',
    MANAGEMENT: 'Management',
    MARKETING: 'Marketing',
    OPERATIONS: 'Operations',
    PURCHASE: 'Purchase',
    SALES: 'Sales',
    OTHER: 'Other',
} as const;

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
