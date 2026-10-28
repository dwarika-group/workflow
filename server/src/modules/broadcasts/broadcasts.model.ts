import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT, SEARCH_LIST_SELECT } from './broadcasts.constants';
import type { CreateBody } from './broadcasts.validation';

export type BroadcastRow = Prisma.BroadcastMessageGetPayload<{ select: typeof LIST_SELECT }>;
export type BroadcastSearchRow = Prisma.BroadcastMessageGetPayload<{ select: typeof SEARCH_LIST_SELECT }>;

export const findOrderedIdsRaw = (startDate: Date, endDate: Date, order: string) => {
    const dir = order === 'OLDEST' ? 'ASC' : 'DESC';
    return prisma.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id FROM "BroadcastMessage" WHERE created_at >= $1 AND created_at < $2` +
            ` ORDER BY COALESCE(executed_at, scheduled_at, created_at) ${dir}`,
        startDate,
        endDate,
    );
};

export const findAllInYear = (startDate: Date, endDate: Date): Promise<BroadcastRow[]> =>
    prisma.broadcastMessage.findMany({
        where: { created_at: { gte: startDate, lt: endDate } },
        select: LIST_SELECT,
    });

export const findByIds = (ids: string[]): Promise<BroadcastRow[]> =>
    prisma.broadcastMessage.findMany({ where: { id: { in: ids } }, select: LIST_SELECT });

export const createBroadcastRow = (
    employeeId: string,
    recipients: string[],
    data: Omit<CreateBody, 'recipients'>,
): Promise<BroadcastRow> =>
    prisma.broadcastMessage.create({
        data: {
            ...data,
            employee_id: employeeId,
            recipients: { create: recipients.map((userId) => ({ employee_id: userId })) },
        },
        select: LIST_SELECT,
    });

export const findForWithdraw = (id: string) =>
    prisma.broadcastMessage.findUnique({ where: { id }, select: { id: true, executed_at: true, frequency: true } });

export const deleteBroadcastRow = (id: string) => prisma.broadcastMessage.delete({ where: { id } });

export const updateBroadcastFrequency = (id: string): Promise<BroadcastRow> =>
    prisma.broadcastMessage.update({ where: { id }, data: { frequency: null }, select: LIST_SELECT });

export const findForSearch = (where: Prisma.BroadcastMessageWhereInput): Promise<BroadcastSearchRow[]> =>
    prisma.broadcastMessage.findMany({ where, select: SEARCH_LIST_SELECT });
