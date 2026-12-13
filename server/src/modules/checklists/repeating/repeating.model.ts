import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { RECURRING_LIST_SELECT } from './repeating.constants';
import { SEARCH_TASK_SELECT } from 'modules/checklists/checklists.constants';
import { findTaskIdsByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export type RecurringRow = Prisma.ChecklistTaskRepeatingGetPayload<{ select: typeof RECURRING_LIST_SELECT }>;

type Client = Prisma.TransactionClient;

export const findRepeatingTaskIds = (employeeId: string, order: string): Promise<string[]> =>
    findTaskIdsByWhere(
        {
            doer_id: employeeId,
            repeating_id: { not: null },
            completed_at: null,
            verified_at: null,
        },
        order,
    );

export const countActiveBlueprints = (
    doer_id: string,
    frequency: RecurringRow['frequency'],
    client: Client = prisma,
): Promise<number> => client.checklistTaskRepeating.count({ where: { doer_id, frequency } });

export const createBlueprintRule = (
    data: Prisma.ChecklistTaskRepeatingUncheckedCreateInput,
    client: Client = prisma,
): Promise<RecurringRow> => client.checklistTaskRepeating.create({ data, select: RECURRING_LIST_SELECT });

export const createManyTasksForBlueprint = (data: Prisma.ChecklistTaskCreateManyInput[], client: Client = prisma) =>
    client.checklistTask.createMany({ data, skipDuplicates: true });

export const setBlueprintExecutedAt = (id: string, executed_at: Date, client: Client) =>
    client.checklistTaskRepeating.update({ where: { id }, data: { executed_at } });

export const updateBlueprintRemarks = (id: string, remarks: string, client: Client) =>
    client.checklistTaskRepeating.update({ where: { id }, data: { remarks }, select: RECURRING_LIST_SELECT });

export const findCreatedBlueprintTasks = (
    recurringId: string,
    dates: Date[],
    client: Client = prisma,
): Promise<TaskRow[]> =>
    client.checklistTask.findMany({
        where: { repeating_id: recurringId, planned_at: { in: dates } },
        select: SEARCH_TASK_SELECT,
    });

export const findBlueprintForDiscontinue = (id: string, client: Client = prisma) =>
    client.checklistTaskRepeating.findUnique({
        where: { id },
        select: { id: true, doer_id: true, frequency: true, remarks: true, executed_at: true },
    });

export const deleteBlueprintWithTasks = async (id: string, remarks: string | null, tx: Client) => {
    const tasks = await tx.checklistTask.findMany({ where: { repeating_id: id }, select: { id: true } });
    await tx.checklistTask.deleteMany({ where: { repeating_id: id, completed_at: null, verified_at: null } });
    if (remarks) await tx.checklistTask.updateMany({ where: { repeating_id: id }, data: { remarks } });
    await tx.checklistTaskRepeating.delete({ where: { id } });
    return tasks.map(({ id }) => id);
};

export const findActiveBlueprints = (
    employeeId: string,
    frequency: RecurringRow['frequency'],
): Promise<RecurringRow[]> =>
    prisma.checklistTaskRepeating.findMany({
        where: { doer_id: employeeId, frequency },
        select: RECURRING_LIST_SELECT,
        orderBy: { starts_at: 'asc' },
    });

export const findBlueprintsByIds = (ids: string[]): Promise<RecurringRow[]> =>
    prisma.checklistTaskRepeating.findMany({
        where: { id: { in: ids } },
        select: RECURRING_LIST_SELECT,
    });
