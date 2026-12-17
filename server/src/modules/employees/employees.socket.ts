import { prisma } from 'config/database.config';
import { emitToUsers } from 'core/emitter';
import type { ShapedRecord } from './employees.record';

export const employeeRecordAudience = async (employeeId: string): Promise<string[]> => {
    const readers = await prisma.employeePermission.findMany({
        where: { name: 'EMPLOYEES', employee: { deleted_at: null } },
        select: { employee_id: true },
    });
    return [employeeId, ...readers.map(({ employee_id }) => employee_id)];
};

export const emitEmployeeRecords = async (employeeId: string, records: ShapedRecord[] | null): Promise<void> => {
    if (!records) return;
    emitToUsers(await employeeRecordAudience(employeeId), 'employees:records:modify', {
        employee_id: employeeId,
        records,
    });
};
