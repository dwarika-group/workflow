import { buildYearWhere } from 'util/search.util';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { err } from 'util/errors.util';
import type { UpdateLeaveBody } from './leaves.types';
import { LEAVE_LIST_SELECT } from './leaves.constants';

export type LeaveRow = Prisma.TimetableLeaveGetPayload<{ select: typeof LEAVE_LIST_SELECT }>;

type Client = Prisma.TransactionClient;

export const runTransaction = <T>(fn: (tx: Client) => Promise<T>): Promise<T> => prisma.$transaction(fn);

export const lockLeaveWrites = (client: Client) =>
    client.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('timetable-leave'))::text`;

export async function ensureLeaveDateAvailable(client: Client, data: UpdateLeaveBody, excludeId?: string) {
    const { date, employee_id, status, note } = data;
    const conflicts: Prisma.TimetableLeaveWhereInput[] = [
        { status: status === 'ON_DUTY' ? 'LEAVE' : { in: ['LEAVE', 'HALF_DAY'] } },
    ];
    if (status === 'ON_DUTY') conflicts.push({ status, note });
    const existing = await client.timetableLeave.findFirst({
        where: {
            date,
            employee_id,
            OR: conflicts,
            ...(excludeId && { id: { not: excludeId } }),
        },
        select: { status: true },
    });
    if (existing?.status === 'ON_DUTY') {
        throw err('An On Duty entry with this note already exists for this employee on this date.', 409);
    }
    if (existing) throw err('A leave record already exists for this employee on this date.', 409);
}

export const findLeavesForList = (order: string, year?: number): Promise<LeaveRow[]> =>
    prisma.timetableLeave.findMany({
        select: LEAVE_LIST_SELECT,
        where: buildYearWhere(year, 'date'),
        orderBy: [{ date: order === 'OLDEST' ? 'asc' : 'desc' }, { id: 'asc' }],
    });

export const findLeavesByIds = (ids: string[]): Promise<LeaveRow[]> =>
    prisma.timetableLeave.findMany({
        where: { id: { in: ids } },
        select: LEAVE_LIST_SELECT,
    });

export const findEmployeeBasic = (employeeId: string, client: Client = prisma) =>
    client.employee.findUnique({
        where: { id: employeeId },
        select: { id: true, deleted_at: true },
    });

export const createLeaveRow = (
    data: Prisma.TimetableLeaveUncheckedCreateInput,
    client: Client = prisma,
): Promise<LeaveRow> => client.timetableLeave.create({ data, select: LEAVE_LIST_SELECT });

export const deleteLeaveRow = (id: string, client: Client) => client.timetableLeave.delete({ where: { id } });

export const findLeaveExists = (id: string, client: Client) =>
    client.timetableLeave.findUnique({
        where: { id },
        select: { id: true, employee_id: true, date: true },
    });

export const updateLeaveRow = (id: string, data: UpdateLeaveBody, client: Client): Promise<LeaveRow> =>
    client.timetableLeave.update({ where: { id }, data, select: LEAVE_LIST_SELECT });

export const findLeavesByDateAndStatus = (
    start: Date,
    end: Date,
    status: LeaveRow['status'] | { in: LeaveRow['status'][] },
): Promise<LeaveRow[]> =>
    prisma.timetableLeave.findMany({
        where: { date: { gte: start, lt: end }, status },
        select: LEAVE_LIST_SELECT,
    });

export const updateManyLeaveStatus = (ids: string[], status: LeaveRow['status'], client: Client = prisma) =>
    client.timetableLeave.updateMany({
        where: { id: { in: ids } },
        data: { status },
    });

export const deleteManyLeaves = (ids: string[], client: Client = prisma) =>
    client.timetableLeave.deleteMany({ where: { id: { in: ids } } });

export const findLeaveIdsByWeekdayAndStatusRaw = (
    day: number,
    status: LeaveRow['status'],
    from: string,
) => prisma.$queryRaw<{ id: string }[]>`
    SELECT id FROM "TimetableLeave" WHERE EXTRACT(DOW FROM date) = ${day} AND status = ${status} AND date >= ${from}::date`;
