import { buildYearWhere } from 'util/search.util';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { HOLIDAY_LIST_SELECT } from './holidays.constants';

export type HolidayRow = Prisma.TimetableHolidayGetPayload<{ select: typeof HOLIDAY_LIST_SELECT }>;

export const findHolidaysForList = (order: string, currentYear: number, year?: number): Promise<HolidayRow[]> =>
    prisma.timetableHoliday.findMany({
        select: HOLIDAY_LIST_SELECT,
        where:
            year === undefined
                ? { date: { lt: new Date(Date.UTC(currentYear + 1, 0, 1)) } }
                : buildYearWhere(year, 'date'),
        orderBy: [{ date: order === 'OLDEST' ? 'asc' : 'desc' }, { id: 'asc' }],
    });

export const findHolidaysByIds = (ids: string[]): Promise<HolidayRow[]> =>
    prisma.timetableHoliday.findMany({
        where: { id: { in: ids } },
        select: HOLIDAY_LIST_SELECT,
    });

export const findHolidayForUpdate = (id: string) =>
    prisma.timetableHoliday.findUnique({
        where: { id },
        select: {
            id: true,
            name_id: true,
            date: true,
            status: true,
        },
    });

export const findFutureHolidayDates = (holidayId: string, from: Date): Promise<HolidayRow[]> =>
    prisma.timetableHoliday.findMany({
        where: { name_id: holidayId, date: { gte: from } },
        select: HOLIDAY_LIST_SELECT,
        orderBy: { date: 'asc' },
    });

export const updateManyHolidayDatesStatus = (ids: string[], status: HolidayRow['status']) =>
    prisma.timetableHoliday.updateMany({
        where: { id: { in: ids } },
        data: { status },
    });
