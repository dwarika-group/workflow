import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { CLOSURE_LIST_SELECT } from './closures.constants';

export type ClosureRow = Prisma.TimetableClosureGetPayload<{ select: typeof CLOSURE_LIST_SELECT }>;

export const findClosuresInYear = (start: Date, end: Date, order: string): Promise<ClosureRow[]> =>
    prisma.timetableClosure.findMany({
        where: { date: { gte: start, lt: end } },
        select: CLOSURE_LIST_SELECT,
        orderBy: { date: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findClosuresByIds = (ids: string[]): Promise<ClosureRow[]> =>
    prisma.timetableClosure.findMany({
        where: { id: { in: ids } },
        select: CLOSURE_LIST_SELECT,
    });

export const createClosuresTx = (items: Prisma.TimetableClosureCreateInput[]): Promise<ClosureRow[]> =>
    prisma.$transaction(items.map((data) => prisma.timetableClosure.create({ data, select: CLOSURE_LIST_SELECT })));

export const findClosureExists = (id: string) =>
    prisma.timetableClosure.findUnique({
        where: { id },
        select: { id: true, date: true },
    });

export const deleteClosureRow = (id: string) => prisma.timetableClosure.delete({ where: { id } });

export const updateClosureRow = (id: string, data: Prisma.TimetableClosureUpdateInput): Promise<ClosureRow> =>
    prisma.timetableClosure.update({
        where: { id },
        data,
        select: CLOSURE_LIST_SELECT,
    });

export const findClosuresByDateAndStatus = (
    start: Date,
    end: Date,
    status: ClosureRow['status'] | { in: ClosureRow['status'][] },
): Promise<ClosureRow[]> =>
    prisma.timetableClosure.findMany({
        where: { date: { gte: start, lt: end }, status },
        select: CLOSURE_LIST_SELECT,
    });

export const deleteManyClosures = (ids: string[]) => prisma.timetableClosure.deleteMany({ where: { id: { in: ids } } });

export const findClosureIdsByWeekdayRaw = (day: number, from: string) => prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "TimetableClosure" WHERE EXTRACT(DOW FROM date) = ${day} AND date >= ${from}::date`;

export const findClosureIdsByWeekdayAndStatusRaw = (
    day: number,
    status: ClosureRow['status'],
    from: string,
) => prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "TimetableClosure" WHERE EXTRACT(DOW FROM date) = ${day} AND status = ${status} AND date >= ${from}::date`;
