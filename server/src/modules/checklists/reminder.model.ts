import { prisma } from 'config/database.config';
import { pendingStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { pendingChecklistTaskWhere } from './checklists.model';
import { taskReminderRecipientWhere } from './reminder.constants';

export const loadReminderEmployees = () =>
    prisma.employee.findMany({
        where: taskReminderRecipientWhere,
        select: {
            id: true,
            name: true,
            phone: true,
            phone_code: true,
            email: true,
            start_time: true,
            working_hours: true,
        },
    });

export const loadPendingReminderCount = async (employeeId: string): Promise<number> => {
    const [checklist, chainlist] = await Promise.all([
        prisma.checklistTask.count({ where: pendingChecklistTaskWhere(employeeId) }),
        pendingStepTaskWhere(employeeId).then((where) => prisma.chainlistRowTask.count({ where })),
    ]);
    return checklist + chainlist;
};
