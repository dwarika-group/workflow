import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';

export const REMINDER_EMPLOYEES_REVISION = 'checklists:reminders:employees:revision';
export const REMINDER_CHAINLIST_REVISION = 'checklists:reminders:chainlists:revision';
export const REMINDER_CALENDAR_REVISION = 'checklists:reminders:calendar:revision';
export const REMINDER_CHECKLIST_TASKS_REVISION = (employeeId: string): string =>
    `checklists:reminders:checklists:revision:${employeeId}`;
export const REMINDER_CHAINLIST_TASKS_REVISION = (employeeId: string): string =>
    `checklists:reminders:chainlists:revision:${employeeId}`;

export const taskReminderRecipientWhere = {
    deleted_at: null,
    settings: { none: { name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false } },
};
