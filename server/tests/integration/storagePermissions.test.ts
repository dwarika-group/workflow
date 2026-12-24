import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { CLOUD_STORAGE_MAX } from 'config/env.config';
import { generateFilename } from 'util/file.util';
import { STORAGE_GB, STORAGE_MESSAGES, storageBytes } from 'util/storageLimits';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { invalidatePermissions, invalidateUser } from 'util/token.util';
import { resolvePermissions, resolveUser } from 'util/user.util';
import {
    createEmployee as createEmployeeRecord,
    read,
    readSessionEmployee,
    readWithStorage,
    updateEmployee,
} from 'modules/employees/employees.service';
import { iUpdate, type CreateBody, type UpdateBody } from 'modules/employees/employees.validation';
import { createEmployee, createScope } from '../fixtures';

let scope = createScope();

afterEach(async () => {
    await prisma.storageFile.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await prisma.employeePermission.deleteMany({ where: { employee_id: { in: scope.employeeIds } } });
    await Promise.all(scope.employeeIds.flatMap((id) => [invalidatePermissions(id), invalidateUser(id)]));
    await scope.cleanup();
    scope = createScope();
});

const save = (id: string, body: Record<string, unknown>) => updateEmployee(id, body as UpdateBody, true);

const storageOf = async (id: string) => {
    const [permission, employee] = await Promise.all([
        prisma.employeePermission.findFirst({
            where: { employee_id: id, name: 'STORAGE' },
            select: { status: true, amount: true },
        }),
        prisma.employee.findUnique({ where: { id }, select: { storage: true } }),
    ]);
    return { permission, storage: employee!.storage };
};

const issues = (permissions: unknown[]) => {
    const parsed = iUpdate.schema.safeParse({ permissions });
    return parsed.success ? [] : parsed.error.issues.map(({ message, path }) => ({ message, path: path.join('.') }));
};

describe('storage permission', () => {
    it('saves the size on the permission and on the employee together', async () => {
        const employee = await createEmployee(scope, 'storage permission');

        await save(employee.id, { permissions: [{ module: 'STORAGE', type: 'WRITE', amount: CLOUD_STORAGE_MAX }] });

        expect(await storageOf(employee.id)).toEqual({
            permission: { status: 'WRITE', amount: CLOUD_STORAGE_MAX },
            storage: CLOUD_STORAGE_MAX,
        });
    });

    it('removes the permission when switched off and keeps the last size', async () => {
        const employee = await createEmployee(scope, 'storage switched off');
        await save(employee.id, { permissions: [{ module: 'STORAGE', type: 'READ', amount: 1 }] });
        expect(await storageOf(employee.id)).toEqual({ permission: { status: 'WRITE', amount: 1 }, storage: 1 });

        await save(employee.id, { permissions: [{ module: 'CHECKLISTS', type: 'READ' }] });

        expect(await storageOf(employee.id)).toEqual({ permission: null, storage: 1 });
    });

    it('keeps the Storage size when System Owner is turned on, on update and on create', async () => {
        const employee = await createEmployee(scope, 'storage owner');
        await prisma.employeeSetting.create({
            data: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.IS_OWNER, status: false },
        });
        await save(employee.id, { permissions: [{ module: 'STORAGE', type: 'WRITE', amount: 2 }] });

        await save(employee.id, { is_owner: true });
        expect(await storageOf(employee.id)).toEqual({ permission: { status: 'WRITE', amount: 2 }, storage: 2 });

        await save(employee.id, { is_owner: true, permissions: [{ module: 'STORAGE', type: 'WRITE', amount: 3 }] });
        expect(await storageOf(employee.id)).toEqual({ permission: { status: 'WRITE', amount: 3 }, storage: 3 });

        const tag = Math.random().toString(36).slice(2, 10);
        const { employee: created } = await createEmployeeRecord(
            {
                name: `Test storage created ${tag}`,
                phone_code: '+1',
                phone: tag,
                gender: 'OTHER',
                qualification: 'BACHELORS',
                designation: 'Tester',
                department: 'Engineering',
                birth_date: null,
                blood_group: 'A_POS',
                email: `test-${tag}@example.com`,
                start_time: '09:00',
                working_hours: 8,
                break_duration: 30,
                permissions: [{ module: 'STORAGE', type: 'WRITE', amount: 1 }],
            } as CreateBody,
            true,
        );
        scope.track({ employeeId: created.id });
        expect(await storageOf(created.id)).toEqual({ permission: { status: 'WRITE', amount: 1 }, storage: 1 });
    });

    it('validates the size', () => {
        expect(issues([{ module: 'STORAGE', type: 'WRITE', amount: 0 }])).toEqual([
            { message: STORAGE_MESSAGES.amount, path: 'permissions.0.amount' },
        ]);
        expect(issues([{ module: 'STORAGE', type: 'WRITE', amount: CLOUD_STORAGE_MAX + 5 }])).toEqual([
            { message: `Storage cannot exceed ${CLOUD_STORAGE_MAX} GB.`, path: 'permissions.0.amount' },
        ]);
        expect(issues([{ module: 'STORAGE', type: 'WRITE' }])).toEqual([
            { message: 'Storage size is required.', path: 'permissions.0.amount' },
        ]);
        expect(issues([{ module: 'CHECKLISTS', type: 'READ', amount: 1 }])).toEqual([
            { message: 'Amount is only allowed for Storage.', path: 'permissions.0.amount' },
        ]);
        expect(issues([{ module: 'STORAGE', type: 'WRITE', amount: 1 }])).toEqual([]);
    });

    it('returns the storage block with the signed-in employee', async () => {
        const employee = await createEmployee(scope, 'storage session');
        const summary = async () => (await readSessionEmployee((await resolveUser(employee.id))!)).storage;

        expect(await summary()).toBeUndefined();
        expect((await readWithStorage(employee.id)).storage).toBeUndefined();

        await save(employee.id, { permissions: [{ module: 'STORAGE', type: 'WRITE', amount: 1 }] });
        await prisma.storageFile.create({
            data: {
                employee_id: employee.id,
                data: generateFilename('pdf'),
                name: 'used.pdf',
                mime: 'application/pdf',
                size: 100,
            },
        });
        expect(await summary()).toEqual({
            used: 100,
            left: STORAGE_GB - 100,
            limit: STORAGE_GB,
            total: storageBytes(CLOUD_STORAGE_MAX),
        });
        expect((await readWithStorage(employee.id)).storage).toEqual(await summary());
    });

    it('carries the amount on the Storage permission only', async () => {
        const employee = await createEmployee(scope, 'storage amount response');
        await save(employee.id, {
            permissions: [
                { module: 'STORAGE', type: 'WRITE', amount: 1 },
                { module: 'CHECKLISTS', type: 'READ' },
            ],
        });

        const expected = [
            { module: 'CHECKLISTS', status: 'READ' },
            { module: 'STORAGE', status: 'WRITE', amount: 1 },
        ];
        const sorted = (rows: { module: string }[]) => [...rows].sort((a, b) => a.module.localeCompare(b.module));
        expect(sorted(await resolvePermissions(employee.id))).toEqual(expected);
        expect(sorted((await read(employee.id)).permissions)).toEqual(expected);
    });
});
