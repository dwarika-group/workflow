import { prisma } from 'config/database.config';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';

export const createActivity = (employeeId: string, route: string): Promise<void> =>
    prisma.employeeActivity.create({ data: { employee_id: employeeId, route } }).then(() => undefined);

export const findUnexecutedBefore = (cutoff: Date) =>
    prisma.employeeActivity.findMany({
        where: {
            executed_at: null,
            created_at: { lt: cutoff },
            employee: { settings: { some: { name: EMPLOYEE_SETTING_TYPE.GENERATE_ATTENDANCE, status: true } } },
        },
        select: {
            id: true,
            employee_id: true,
            created_at: true,
            employee: { select: { working_hours: true, break_duration: true } },
        },
        orderBy: { created_at: 'asc' },
    });

export const markExecutedBatch = (winners: { id: string; center: number }[]): Promise<unknown> =>
    prisma.$transaction(
        [...winners]
            .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
            .map(({ id, center }) =>
                prisma.employeeActivity.update({ where: { id }, data: { executed_at: new Date(center) } }),
            ),
    );

export const markProcessedBatch = (ids: string[], processedAt: Date): Promise<unknown> =>
    prisma.employeeActivity.updateMany({ where: { id: { in: ids } }, data: { executed_at: processedAt } });
