import { prisma } from 'config/database.config';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { LATEST_ACTIVITY_SELECT } from 'util/activity.util';
import { PHOTO_RECORD_SELECT } from 'modules/employees/employees.record';

export const findEmployeeByPhone = (phone: string) =>
    prisma.employee.findUnique({
        where: { phone },
        select: { id: true, deleted_at: true, email: true, phone_code: true },
    });

export const findEmployeeWithPermissionsByPhone = (phone: string) =>
    prisma.employee.findUnique({
        where: { phone },
        include: {
            activities: LATEST_ACTIVITY_SELECT.activities,
            permissions: { select: { name: true, status: true, amount: true } },
            settings: { where: { name: EMPLOYEE_SETTING_TYPE.IS_OWNER }, select: { name: true, status: true } },
            records: PHOTO_RECORD_SELECT,
        },
    });
