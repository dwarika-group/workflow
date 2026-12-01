import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { err } from 'util/errors.util';
import type { Calendar } from 'util/office.util';
import { fromZonedWallClock, getPastPlanningFloor, isLatestEligiblePastDate } from 'util/timezone.util';
import type { CreateClosureItem, UpdateClosureBody } from './closures.types';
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

async function ensureClosureDateAvailable(tx: Prisma.TransactionClient, date: Date, excludeId?: string) {
    const existing = await tx.timetableClosure.findFirst({
        where: { date, ...(excludeId && { id: { not: excludeId } }) },
        select: { id: true },
    });
    if (existing) throw err('A closure already exists on this date.', 409);
}

export const createClosuresTx = (items: CreateClosureItem[], today: Date, calendar?: Calendar): Promise<ClosureRow[]> =>
    prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('timetable-closure'))::text`;
        const pastClosures = calendar
            ? await tx.timetableClosure.findMany({
                  where: { date: { gte: getPastPlanningFloor(), lt: today } },
                  select: { date: true },
              })
            : [];
        const takenDates = new Set(pastClosures.map(({ date }) => date.getTime()));
        const rows: ClosureRow[] = [];
        for (const data of items) {
            await ensureClosureDateAvailable(tx, data.date);
            if (
                calendar &&
                data.date < today &&
                !(await isLatestEligiblePastDate(
                    data.date,
                    today,
                    (day) => calendar.isOfficeClosed(fromZonedWallClock(day)) || takenDates.has(day.getTime()),
                ))
            )
                throw err('Choose the last available day to record a past closure.', 422);
            rows.push(await tx.timetableClosure.create({ data, select: CLOSURE_LIST_SELECT }));
        }
        return rows;
    });

export const findClosureExists = (id: string) =>
    prisma.timetableClosure.findUnique({
        where: { id },
        select: { id: true, date: true },
    });

export const deleteClosureRow = (id: string) => prisma.timetableClosure.delete({ where: { id } });

export const updateClosureRow = (id: string, data: UpdateClosureBody): Promise<ClosureRow> =>
    prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('timetable-closure'))::text`;
        await ensureClosureDateAvailable(tx, data.date, id);
        return tx.timetableClosure.update({ where: { id }, data, select: CLOSURE_LIST_SELECT });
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
