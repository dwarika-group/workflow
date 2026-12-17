import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';

export const taskReminderRecipientWhere = {
    deleted_at: null,
    settings: { none: { name: EMPLOYEE_SETTING_TYPE.TASK_REMINDERS, status: false } },
};
