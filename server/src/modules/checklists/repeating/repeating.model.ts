import { toZonedUTCDay } from 'util/timezone.util';
import { buildYearWhere } from 'util/search.util';
import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { RECURRING_LIST_SELECT } from './repeating.constants';
import { SEARCH_TASK_SELECT } from 'modules/checklists/checklists.constants';
import { findTasksByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export type RecurringRow = Prisma.ChecklistTaskRepeatingGetPayload<{ select: typeof RECURRING_LIST_SELECT }>;

type Client = Prisma.TransactionClient;

export const findRepeatingTasks = (employeeId: string, order: string, year?: number): Promise<TaskRow[]> =>
    findTasksByWhere(
        {
            doer_id: employeeId,
            repeating_id: { not: null },
            completed_at: null,
            verified_at: null,
            ...buildYearWhere(year, 'planned_at'),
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

export const touchBlueprint = (id: string, client: Client = prisma) =>
    client.checklistTaskRepeating.update({ where: { id }, data: { updated_at: new Date() } });

export const findCreatedBlueprintTasks = (
    recurringId: string,
    dates: Date[],
    client: Client = prisma,
): Promise<TaskRow[]> =>
    client.checklistTask.findMany({
        where: { repeating_id: recurringId, planned_at: { in: dates } },
        select: SEARCH_TASK_SELECT,
    });

export const findBlueprintForDiscontinue = (id: string) =>
    prisma.checklistTaskRepeating.findUnique({
        where: { id },
        select: { id: true, doer_id: true, frequency: true },
    });

export const deleteBlueprintWithTasks = (id: string) =>
    prisma.$transaction(async (tx) => {
        const today = toZonedUTCDay(new Date());
        const pending = { repeating_id: id, completed_at: null, verified_at: null };
        const overdue = await tx.checklistTask.findMany({
            where: { ...pending, planned_at: { lt: today } },
            select: SEARCH_TASK_SELECT,
        });
        await tx.checklistTask.deleteMany({ where: { ...pending, planned_at: { gte: today } } });
        await tx.checklistTaskRepeating.delete({ where: { id } });
        return overdue;
    });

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
