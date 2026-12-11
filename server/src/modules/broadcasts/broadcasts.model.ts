import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT } from './broadcasts.constants';
import { TIMEZONE } from 'util/timezone.util';
import type { CreateBody, ListQuery, SearchQuery } from './broadcasts.validation';

export type BroadcastRow = Prisma.BroadcastMessageGetPayload<{ select: typeof LIST_SELECT }>;
const dateMatches = (column: Prisma.Sql, pattern: string) =>
    Prisma.sql`checklist_search_date((${column} AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date) LIKE ${pattern}`;

function matchesTerm(term: string) {
    const pattern = '%' + term.replace(/[\\%_]/g, (character) => '\\' + character) + '%';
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
        ${terms?.length ? Prisma.sql`AND ${Prisma.join(terms.map(matchesTerm), ' AND ')}` : Prisma.empty}
        ORDER BY COALESCE(message.executed_at, message.scheduled_at, message.created_at) ${direction},
                 message.id ${direction}
    `;
    return rows.map(({ id }) => id);
}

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
