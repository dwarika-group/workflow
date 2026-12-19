import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import {
    deactivateEmployee,
    listEmployees,
    read,
    removeEmployeeRecordFile,
    restore,
    updateEmployee,
} from 'modules/employees/employees.service';
import { EMPLOYEE_DETAIL_KEY, EMPLOYEE_ITEM_KEY, EMPLOYEES_LIST_KEY } from 'modules/employees/employees.constants';
import { createEmployee, createScope } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const cachedItem = async (id: string) =>
    JSON.parse((await redisRecord.get(EMPLOYEE_ITEM_KEY(id)))!) as Record<string, unknown>;

describe('employee cache', () => {
    it('lists ids, caches each employee, and refreshes the edited item in place', async () => {
        const employee = await createEmployee(scope, 'cache item');
        await redis.del(EMPLOYEES_LIST_KEY());

        const { employees } = await listEmployees(1);
        expect(employees.length).toBeGreaterThan(0);
        expect(JSON.parse((await redisRecord.get(EMPLOYEES_LIST_KEY()))!)).toContain(employee.id);
        await listEmployees(Number.MAX_SAFE_INTEGER);
        await read(employee.id);
        expect(await redis.exists(EMPLOYEE_DETAIL_KEY(employee.id))).toBe(1);

        await updateEmployee(employee.id, { designation: 'Cache refreshed' }, true);
        expect(await redis.exists(EMPLOYEES_LIST_KEY())).toBe(1);
        expect(await redis.exists(EMPLOYEE_DETAIL_KEY(employee.id))).toBe(0);
        expect(await cachedItem(employee.id)).toMatchObject({ designation: 'Cache refreshed' });
    });

    it('deactivates once, then treats a repeat as already done', async () => {
        const employee = await createEmployee(scope, 'cache deactivate');

        expect(await deactivateEmployee(employee.id)).toBe(true);
        expect(await cachedItem(employee.id)).toMatchObject({ is_deleted: true });
        expect(await deactivateEmployee(employee.id)).toBe(false);
        expect(await deactivateEmployee('missing-employee')).toBe(false);

        await restore(employee.id);
        expect(await cachedItem(employee.id)).toMatchObject({ is_deleted: false });
        await expect(restore(employee.id)).rejects.toMatchObject({
            code: 409,
            data: { id: employee.id, is_deleted: false },
        });
    });

    it('answers actions on a missing employee with 404', async () => {
        await expect(updateEmployee('missing-employee', { designation: 'x' }, true)).rejects.toMatchObject({
            code: 404,
            message: 'Employee no longer exists.',
        });
        await expect(restore('missing-employee')).rejects.toMatchObject({ code: 404 });
        expect(await removeEmployeeRecordFile('missing-employee', 'photo', 'gone.webp')).toBeNull();
        expect(await removeEmployeeRecordFile('missing-employee', 'document', 'gone.pdf')).toBeNull();
    });

    it('keeps the owner check as a conflict', async () => {
        const employee = await createEmployee(scope, 'cache owner');
        await prisma.employeeSetting.upsert({
            where: { employee_id_name: { employee_id: employee.id, name: 'IS_OWNER' } },
            create: { employee_id: employee.id, name: 'IS_OWNER', status: true },
            update: { status: true },
        });
        await expect(deactivateEmployee(employee.id)).rejects.toMatchObject({ code: 409 });
    });
});
