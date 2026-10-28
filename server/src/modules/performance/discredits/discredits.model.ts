import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { LIST_SELECT } from './discredits.constants';

export type DiscreditRow = Prisma.PerformanceDiscreditGetPayload<{
    select: typeof LIST_SELECT;
}>;

type Client = Prisma.TransactionClient;

export const runTransaction = <T>(fn: (tx: Client) => Promise<T>): Promise<T> => prisma.$transaction(fn);

export const findEmployeesBasic = (employeeIds: string[], client: Client = prisma) =>
    client.employee.findMany({
        where: { id: { in: employeeIds } },
        select: { id: true, deleted_at: true },
    });

export const createDiscreditRows = (
    data: Prisma.PerformanceDiscreditUncheckedCreateInput[],
    client: Client = prisma,
): Promise<DiscreditRow[]> => client.performanceDiscredit.createManyAndReturn({ data, select: LIST_SELECT });

export const findAllByEmployee = (employeeId: string): Promise<DiscreditRow[]> =>
    prisma.performanceDiscredit.findMany({
        where: { employee_id: employeeId },
        select: LIST_SELECT,
        orderBy: { created_at: 'desc' },
    });

export const findByIds = (ids: string[]): Promise<DiscreditRow[]> =>
    prisma.performanceDiscredit.findMany({
        where: { id: { in: ids } },
        select: LIST_SELECT,
    });

export const findForModify = (id: string) =>
    prisma.performanceDiscredit.findUnique({
        where: { id },
        select: { id: true, employee_id: true },
    });

export const updateDiscreditRow = (id: string, data: Prisma.PerformanceDiscreditUpdateInput): Promise<DiscreditRow> =>
    prisma.performanceDiscredit.update({ where: { id }, data, select: LIST_SELECT });

export const findForWithdraw = (id: string) =>
    prisma.performanceDiscredit.findUnique({
        where: { id },
        select: { id: true, employee_id: true },
    });

export const deleteDiscreditRow = (id: string) => prisma.performanceDiscredit.delete({ where: { id } });

export const findByEmployeeAndYear = (
    where: Prisma.PerformanceDiscreditWhereInput,
    order: string,
): Promise<DiscreditRow[]> =>
    prisma.performanceDiscredit.findMany({
        where,
        select: LIST_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });
