import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { SEARCH_TASK_SELECT } from './checklists.constants';

export type TaskRow = Prisma.ChecklistTaskGetPayload<{ select: typeof SEARCH_TASK_SELECT }>;

type Client = Prisma.TransactionClient;

export const pendingChecklistTaskWhere = (employeeId: string): Prisma.ChecklistTaskWhereInput => ({
    doer_id: employeeId,
    completed_at: null,
});

export const delegatedChecklistTaskWhere = (employeeId: string): Prisma.ChecklistTaskWhereInput => ({
    assigner_id: employeeId,
    doer_id: { not: employeeId },
    verified_at: null,
});

export const awaitingVerificationWhere = (employeeId: string): Prisma.ChecklistTaskWhereInput => ({
    doer_id: employeeId,
    completed_at: { not: null },
    verified_at: null,
});

export const toVerifyWhere = (employeeId: string): Prisma.ChecklistTaskWhereInput => ({
    ...delegatedChecklistTaskWhere(employeeId),
    completed_at: { not: null },
});

export const runTransaction = <T>(fn: (tx: Client) => Promise<T>): Promise<T> => prisma.$transaction(fn);

export const lockChecklistDoer = (client: Client, doerId: string) =>
    client.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('checklist-task'), hashtext(${doerId}))::text`;

export const findMatchingTask = (client: Client, doerId: string, name: string, plannedAt: Date) =>
    client.checklistTask.findFirst({
        where: { doer_id: doerId, planned_at: plannedAt, name: { equals: name, mode: 'insensitive' } },
        select: { id: true },
    });

export const findMatchingTaskDates = (client: Client, doerId: string, name: string, plannedDates: Date[]) =>
    client.checklistTask.findMany({
        where: { doer_id: doerId, planned_at: { in: plannedDates }, name: { equals: name, mode: 'insensitive' } },
        select: { planned_at: true },
    });

export const findTaskById = (id: string): Promise<TaskRow | null> =>
    prisma.checklistTask.findUnique({ where: { id }, select: SEARCH_TASK_SELECT });
export const findTasksByIds = (ids: string[]): Promise<TaskRow[]> =>
    prisma.checklistTask.findMany({ where: { id: { in: ids } }, select: SEARCH_TASK_SELECT });

export const findTaskBasic = (id: string, client: Client = prisma) =>
    client.checklistTask.findUnique({
        where: { id },
        select: {
            id: true,
            assigner_id: true,
            doer_id: true,
            repeating_id: true,
            name: true,
            completed_at: true,
            verified_at: true,
            planned_at: true,
        },
    });

export const findTaskForComplete = (id: string) =>
    prisma.checklistTask.findUnique({
        where: { id },
        select: {
            id: true,
            doer_id: true,
            assigner_id: true,
            completed_at: true,
            verified_at: true,
            repeating_id: true,
        },
    });

export const updateTask = (
    id: string,
    data: Prisma.ChecklistTaskUncheckedUpdateManyInput,
    guard: Prisma.ChecklistTaskWhereInput = {},
    client: Client = prisma,
): Promise<number> => client.checklistTask.updateMany({ where: { id, ...guard }, data }).then((r) => r.count);

export const deleteTask = (id: string, guard: Prisma.ChecklistTaskWhereInput = {}): Promise<number> =>
    prisma.checklistTask.deleteMany({ where: { id, ...guard } }).then((r) => r.count);

export const createSingleTask = (
    data: Prisma.ChecklistTaskUncheckedCreateInput,
    client: Client = prisma,
): Promise<TaskRow> => client.checklistTask.create({ data, select: SEARCH_TASK_SELECT });

export const findTaskIdsByWhere = async (
    where: Prisma.ChecklistTaskWhereInput,
    order = 'OLDEST',
): Promise<string[]> => {
    const direction = order === 'OLDEST' ? 'asc' : 'desc';
    const rows = await prisma.checklistTask.findMany({
        where,
        select: { id: true },
        orderBy: [{ planned_at: direction }, { id: direction }],
    });
    return rows.map(({ id }) => id);
};
