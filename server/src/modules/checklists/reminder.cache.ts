import { prisma } from 'config/database.config';
import { cachedNotificationCheck } from 'util/notificationCache.util';
import { pendingStepTaskWhere } from 'modules/chainlists/chainlists.model';
import { pendingChecklistTaskWhere } from './checklists.model';
import {
    REMINDER_CHAINLIST_REVISION,
    REMINDER_EMPLOYEES_REVISION,
    REMINDER_TASKS_REVISION,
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

export const loadPendingReminderCount = (employeeId: string): Promise<number> =>
    cachedNotificationCheck(
        `checklists:reminders:tasks:${employeeId}`,
        [REMINDER_TASKS_REVISION(employeeId), REMINDER_CHAINLIST_REVISION],
        async () => {
            const chainlistWhere = await pendingStepTaskWhere(employeeId);
            const [checklist, chainlist] = await Promise.all([
                prisma.checklistTask.count({ where: pendingChecklistTaskWhere(employeeId) }),
                prisma.chainlistRowTask.count({ where: chainlistWhere }),
            ]);
            return checklist + chainlist;
        },
    );
