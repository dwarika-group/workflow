import { buildYearWhere } from 'util/search.util';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { err } from 'util/errors.util';
import type { CreateClosureItem, UpdateClosureBody } from './closures.types';
import { CLOSURE_LIST_SELECT } from './closures.constants';

export type ClosureRow = Prisma.TimetableClosureGetPayload<{ select: typeof CLOSURE_LIST_SELECT }>;

export const findClosuresForList = (order: string, year?: number): Promise<ClosureRow[]> =>
    prisma.timetableClosure.findMany({
        select: CLOSURE_LIST_SELECT,
        where: buildYearWhere(year, 'date'),
        orderBy: [{ date: order === 'OLDEST' ? 'asc' : 'desc' }, { id: 'asc' }],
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
    if (existing) throw err('Closure already exists that day.', 409);
}

export const createClosuresTx = (items: CreateClosureItem[], employeeId: string): Promise<ClosureRow[]> =>
    prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('timetable-closure'))::text`;
        const rows: ClosureRow[] = [];
        for (const data of items) {
            await ensureClosureDateAvailable(tx, data.date);
            rows.push(
                await tx.timetableClosure.create({
                    data: { ...data, employee_id: employeeId },
                    select: CLOSURE_LIST_SELECT,
                }),
            );
        }
        return rows;
    });

export const findClosureExists = (id: string) =>
    prisma.timetableClosure.findUnique({
        where: { id },
        select: { id: true, date: true },
    });

export const deleteClosureRow = async (id: string): Promise<boolean> =>
    (await prisma.timetableClosure.deleteMany({ where: { id } })).count > 0;

export const updateClosureRow = (id: string, data: UpdateClosureBody): Promise<ClosureRow | null> =>
    prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('timetable-closure'))::text`;
        if (!(await tx.timetableClosure.findUnique({ where: { id }, select: { id: true } }))) return null;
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
