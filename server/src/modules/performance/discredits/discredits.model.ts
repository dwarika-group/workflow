import { Prisma } from '@prisma/client';
import { anySearchTermSql } from 'util/searchSql';
import { prisma } from 'config/database.config';
import { LIST_SELECT } from './discredits.constants';

export type DiscreditRow = Prisma.PerformanceDiscreditGetPayload<{ select: typeof LIST_SELECT }>;

export const runTransaction = <T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> =>
    prisma.$transaction(fn);

export const findEmployeesBasic = (employeeIds: string[], client: Prisma.TransactionClient) =>
    client.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { id: true, deleted_at: true },
    });

export const createDiscreditRows = (
    data: Prisma.PerformanceDiscreditUncheckedCreateInput[],
    client: Prisma.TransactionClient,
) => client.performanceDiscredit.createManyAndReturn({ data, select: LIST_SELECT });

export const findDiscreditsByIds = (ids: string[]) =>
    prisma.performanceDiscredit.findMany({ where: { id: { in: ids } }, select: LIST_SELECT });

export const findDiscreditBasic = (id: string) =>
    prisma.performanceDiscredit.findUnique({ where: { id }, select: { deductee_id: true } });

export const findDiscredits = (deducteeId: string, order: string, terms: readonly string[] = []) => {
    const direction = order === 'OLDEST' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const match = anySearchTermSql(
        terms,
        (_term, pattern) => Prisma.sql`(
            lower(discredit.note) LIKE ${pattern}
            OR checklist_search_date((discredit.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) LIKE ${pattern}
            OR lower(to_char(discredit.created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata', 'Dy Mon FMDD, YYYY')) LIKE ${pattern}
            OR ('-' || abs(discredit.points)::text || ' points') LIKE ${pattern}
            OR EXISTS (
                SELECT 1 FROM "Employee" AS employee
                WHERE employee.id IN (discredit.deductor_id, discredit.deductee_id)
                AND (lower(employee.name) LIKE ${pattern}
                    OR lower(employee.designation) LIKE ${pattern}
                    OR lower(employee.department) LIKE ${pattern})
            )
        )`,
    );
    return prisma.$queryRaw<DiscreditRow[]>`
        SELECT discredit.id, discredit.deductor_id, discredit.deductee_id, discredit.note,
               discredit.points, discredit.created_at, discredit.updated_at
        FROM "PerformanceDiscredit" AS discredit
        WHERE discredit.deductee_id = ${deducteeId}
        ${terms.length ? Prisma.sql`AND ${match}` : Prisma.empty}
        ORDER BY discredit.created_at ${direction}, discredit.id ${direction}
    `;
};

export const updateDiscreditRow = (id: string, data: Prisma.PerformanceDiscreditUpdateInput) =>
    prisma.performanceDiscredit.update({ where: { id }, data, select: LIST_SELECT });

export const deleteDiscreditRows = (id: string) => prisma.performanceDiscredit.deleteMany({ where: { id } });
