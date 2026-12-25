import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList } from 'services/indexedDb';
import {
    EMPLOYEES_STORE,
    fromStoredEmployee,
    orderEmployees,
    updateStoredEmployees,
    type StoredEmployee,
} from 'providers/EmployeeProvider/EmployeeProvider.cache';
import { applyEmployeeActivities } from 'providers/EmployeeProvider/employeePresence';
import type { Employee } from 'providers/EmployeeProvider';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';

const recent: EmployeeActivity = { status: 'ONLINE', active_at: 1795000000, connected: true, at: 1795000000 };
const older: EmployeeActivity = { status: 'ONLINE', active_at: 1794999940, connected: true, at: 1794999940 };
const employee = (activity = older): Employee => ({
    id: 'a',
    name: 'Employee',
    phone_code: '+91',
    phone: '1234567890',
    permissions: [],
    activity,
});

const stored = async (owner: string) =>
    (await readStoredList<StoredEmployee>(owner, EMPLOYEES_STORE)).map(fromStoredEmployee);

const patch = (owner: string, fields: Partial<Employee>) =>
    updateStoredEmployees(owner, (list) => list.map((item) => (item.id === 'a' ? { ...item, ...fields } : item)));

describe('stored employee presence', () => {
    it('ignores activity for unknown employees instead of creating incomplete profiles', async () => {
        await updateStoredEmployees('presence-no-stubs', (list) =>
            applyEmployeeActivities(list, [{ id: 'unknown', activity: recent }]),
        );
        expect(await stored('presence-no-stubs')).toEqual([]);
    });

    it('updates known employees and keeps their profile fields', async () => {
        const owner = 'presence-known';
        await updateStoredEmployees(owner, () => [employee()]);
        await updateStoredEmployees(owner, (list) => applyEmployeeActivities(list, [{ id: 'a', activity: recent }]));
        expect(await stored(owner)).toEqual([employee(recent)]);
    });

    it('preserves socket activity across delayed list, detail and partial profile writes', async () => {
        const owner = 'presence-delayed';
        await updateStoredEmployees(owner, () => [employee()]);
        await Promise.all([
            updateStoredEmployees(owner, (list) => applyEmployeeActivities(list, [{ id: 'a', activity: recent }])),
            updateStoredEmployees(owner, () => [{ ...employee(), name: 'Updated name' }]),
            patch(owner, { activity: older, designation: 'Engineer' }),
            patch(owner, { phone: '9876543210' }),
        ]);
        expect(await stored(owner)).toEqual([
            { ...employee(recent), name: 'Updated name', designation: 'Engineer', phone: '9876543210' },
        ]);
    });

    it('keeps different signed-in users stores separate', async () => {
        await updateStoredEmployees('presence-owner-a', () => [employee()]);
        await updateStoredEmployees('presence-owner-b', () => [employee()]);
        await updateStoredEmployees('presence-owner-a', (list) =>
            applyEmployeeActivities(list, [{ id: 'a', activity: recent }]),
        );
        expect((await stored('presence-owner-a'))[0]!.activity).toEqual(recent);
        expect((await stored('presence-owner-b'))[0]!.activity).toEqual(older);
    });

    it('orders by registration with pending employees last', () => {
        const list = orderEmployees([
            { ...employee(), id: 'temp_1', is_pending: true },
            { ...employee(), id: 'b', registered_on: '2026-02-01' },
            { ...employee(), id: 'c', registered_on: '2026-01-01' },
        ]);
        expect(list.map(({ id }) => id)).toEqual(['c', 'b', 'temp_1']);
    });
});
