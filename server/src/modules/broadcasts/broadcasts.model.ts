import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT } from './broadcasts.constants';
import { anySearchTermSql } from 'util/searchSql';
import { TIMEZONE } from 'util/timezone.util';
import type { CreateBody, ListQuery, SearchQuery } from './broadcasts.validation';

export type BroadcastRow = Prisma.BroadcastMessageGetPayload<{ select: typeof LIST_SELECT }>;
const dateMatches = (column: Prisma.Sql, pattern: string) =>
    Prisma.sql`checklist_search_date((${column} AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date) LIKE ${pattern}`;

function matchesTerm(_term: string, pattern: string) {
    const people = Prisma.sql`(
        lower(employee.name) LIKE ${pattern}
        OR lower(employee.designation) LIKE ${pattern}
        OR lower(employee.department) LIKE ${pattern}
    )`;
    return Prisma.sql`(
        lower(message.message) LIKE ${pattern}
        OR ${dateMatches(Prisma.sql`message.created_at`, pattern)}
        OR ${dateMatches(Prisma.sql`message.scheduled_at`, pattern)}
        OR ${dateMatches(Prisma.sql`message.executed_at`, pattern)}
        OR message.employee_id IN (
            SELECT employee.id FROM "Employee" employee
            WHERE ${people} OR lower(employee.phone) LIKE ${pattern} OR lower(employee.email) LIKE ${pattern}
        )
        OR message.id IN (
            SELECT recipient.broadcast_id FROM "Broadcast" recipient
            JOIN "Employee" employee ON employee.id = recipient.employee_id
            WHERE ${people}
        )
    )`;
}

export async function findOrderedBroadcastIds(
    order: ListQuery['order'],
    tab: SearchQuery['tab'] = 'all',
    terms?: readonly string[],
): Promise<string[]> {
    const direction = order === 'OLDEST' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const scope =
        tab === 'scheduled'
            ? Prisma.sql`message.executed_at IS NULL`
            : tab === 'sent'
              ? Prisma.sql`message.executed_at IS NOT NULL`
              : Prisma.sql`TRUE`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT message.id FROM "BroadcastMessage" message
        WHERE ${scope}
        ${terms?.length ? Prisma.sql`AND ${anySearchTermSql(terms, matchesTerm)}` : Prisma.empty}
        ORDER BY COALESCE(message.executed_at, message.scheduled_at, message.created_at) ${direction},
                 message.id ${direction}
    `;
    return rows.map(({ id }) => id);
}

export const findScheduledBroadcasts = (): Promise<BroadcastRow[]> =>
    prisma.broadcastMessage.findMany({
        where: { OR: [{ executed_at: null }, { frequency: { not: null }, scheduled_at: { not: null } }] },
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

export const deleteScheduledBroadcastRow = async (id: string): Promise<boolean> =>
    (await prisma.broadcastMessage.deleteMany({ where: { id, executed_at: null } })).count > 0;

export const clearBroadcastFrequency = async (id: string): Promise<BroadcastRow | null> => {
    const { count } = await prisma.broadcastMessage.updateMany({
        where: { id, frequency: { not: null } },
        data: { frequency: null },
    });
    return count ? prisma.broadcastMessage.findUnique({ where: { id }, select: LIST_SELECT }) : null;
};
