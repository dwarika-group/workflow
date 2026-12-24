import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { updateEmployee } from 'modules/employees/employees.service';
import type { UpdateBody } from 'modules/employees/employees.validation';
import { EMPLOYEE_SETTING_TYPE, MODULES } from 'util/types.util';
import { STORAGE_OWNER_AMOUNT } from 'modules/storage/storage.constants';
import { createScope, createEmployee } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await scope.cleanup();
    scope = createScope();
});

const ALL_WRITE = MODULES.map((module) => `${module}:WRITE`).sort();

const withAccess = async (label: string, owner: boolean, permissions: [string, 'READ' | 'WRITE'][]) => {
    const employee = await createEmployee(scope, label);
    await prisma.employeeSetting.create({
        data: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.IS_OWNER, status: owner },
    });
    await prisma.employeePermission.createMany({
        data: permissions.map(([name, status]) => ({
            employee_id: employee.id,
            name: name as never,
            status,
            amount: name === 'STORAGE' ? STORAGE_OWNER_AMOUNT : null,
        })),
    });
    return employee.id;
};

const allWrite = (): [string, 'WRITE'][] => MODULES.map((module) => [module, 'WRITE']);

const accessOf = async (id: string) => {
    const [permissions, owner] = await Promise.all([
        prisma.employeePermission.findMany({ where: { employee_id: id }, select: { name: true, status: true } }),
        prisma.employeeSetting.findFirst({ where: { employee_id: id, name: EMPLOYEE_SETTING_TYPE.IS_OWNER } }),
    ]);
    return { owner: owner?.status ?? false, permissions: permissions.map((p) => `${p.name}:${p.status}`).sort() };
};

const save = (id: string, body: Record<string, unknown>) => updateEmployee(id, body as UpdateBody, true);

describe('saving an employee from the edit dialog', () => {
    it('turns System Owner off and saves the permissions changed in the same save', async () => {
        const owner = await withAccess('owner losing status', true, allWrite());
        await withAccess('owner who stays', true, allWrite());

        await save(owner, {
            is_owner: false,
            permissions: [
                { module: 'CHAINLISTS', type: 'READ' },
                { module: 'PIPELINES', type: 'WRITE' },
            ],
        });

        expect(await accessOf(owner)).toEqual({ owner: false, permissions: ['CHAINLISTS:READ', 'PIPELINES:WRITE'] });
    });

    it('keeps Write on every module when System Owner is turned off and no permissions are sent', async () => {
        const owner = await withAccess('owner off without permissions', true, allWrite());
        await withAccess('owner who stays too', true, allWrite());

        await save(owner, { is_owner: false });

        expect(await accessOf(owner)).toEqual({ owner: false, permissions: ALL_WRITE });
    });

    it('leaves permissions alone when a save does not include them', async () => {
        const employee = await withAccess('profile only', false, [['CHAINLISTS', 'READ']]);

        await save(employee, { designation: 'Lead' });

        expect(await accessOf(employee)).toEqual({ owner: false, permissions: ['CHAINLISTS:READ'] });
    });

    it('still gives a new System Owner Write on every module, whatever permissions are sent', async () => {
        const employee = await withAccess('becoming owner', false, [['CHAINLISTS', 'READ']]);

        await save(employee, { is_owner: true, permissions: [{ module: 'CHAINLISTS', type: 'READ' }] });

        expect(await accessOf(employee)).toEqual({ owner: true, permissions: ALL_WRITE });
    });
});
