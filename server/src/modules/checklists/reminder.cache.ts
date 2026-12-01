import { prisma } from 'config/database.config';
import { cachedNotificationCheck } from 'util/notificationCache.util';
import { pendingStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { pendingChecklistTaskWhere } from './checklists.model';
import {
    REMINDER_CHAINLIST_REVISION,
    REMINDER_EMPLOYEES_REVISION,
    REMINDER_CHECKLIST_TASKS_REVISION,
    REMINDER_CHAINLIST_TASKS_REVISION,
    taskReminderRecipientWhere,
} from './reminder.constants';

export const loadReminderEmployees = () =>
    cachedNotificationCheck('checklists:reminders:employees', [REMINDER_EMPLOYEES_REVISION], () =>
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
        }),
    );

export const loadPendingReminderCount = async (employeeId: string): Promise<number> => {
    const [checklist, chainlist] = await Promise.all([
        cachedNotificationCheck(
            `checklists:reminders:checklists:${employeeId}`,
            [REMINDER_CHECKLIST_TASKS_REVISION(employeeId)],
            () => prisma.checklistTask.count({ where: pendingChecklistTaskWhere(employeeId) }),
        ),
        cachedNotificationCheck(
            `checklists:reminders:chainlists:${employeeId}`,
            [REMINDER_CHAINLIST_TASKS_REVISION(employeeId), REMINDER_CHAINLIST_REVISION],
            async () => prisma.chainlistRowTask.count({ where: await pendingStepTaskWhere(employeeId) }),
        ),
    ]);
    return checklist + chainlist;
};
