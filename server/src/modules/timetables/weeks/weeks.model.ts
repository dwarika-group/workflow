import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { WEEK_LIST_SELECT } from './weeks.constants';

export type WeekRow = Prisma.TimetableWeekGetPayload<{ select: typeof WEEK_LIST_SELECT }>;

export const findAllWeeks = (): Promise<WeekRow[]> =>
    prisma.timetableWeek.findMany({
        select: WEEK_LIST_SELECT,
        orderBy: { day: 'asc' },
    });

export const findWeeksByIds = (ids: string[]): Promise<WeekRow[]> =>
    prisma.timetableWeek.findMany({
        where: { id: { in: ids } },
        select: WEEK_LIST_SELECT,
    });

export const updateWeekRow = (day: number, status: WeekRow['status']): Promise<WeekRow> =>
    prisma.timetableWeek.update({
        where: { day },
        data: { status },
        select: WEEK_LIST_SELECT,
    });
