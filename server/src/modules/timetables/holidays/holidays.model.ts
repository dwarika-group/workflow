import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { HOLIDAY_LIST_SELECT } from './holidays.constants';

export type HolidayRow = Prisma.TimetableHolidayGetPayload<{ select: typeof HOLIDAY_LIST_SELECT }>;

export const findHolidaysInYear = (start: Date, end: Date, order: string): Promise<HolidayRow[]> =>
    prisma.timetableHoliday.findMany({
        where: { date: { gte: start, lt: end } },
        select: HOLIDAY_LIST_SELECT,
        orderBy: { date: order === 'OLDEST' ? 'asc' : 'desc' },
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
            holiday_name_id: true,
            date: true,
            status: true,
        },
    });

export const findFutureHolidayDates = (holidayId: string, from: Date): Promise<HolidayRow[]> =>
    prisma.timetableHoliday.findMany({
        where: { holiday_name_id: holidayId, date: { gte: from } },
        select: HOLIDAY_LIST_SELECT,
        orderBy: { date: 'asc' },
    });

export const updateManyHolidayDatesStatus = (ids: string[], status: HolidayRow['status']) =>
    prisma.timetableHoliday.updateMany({
        where: { id: { in: ids } },
        data: { status },
    });
