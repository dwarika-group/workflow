import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
    cacheEmployee,
    cacheEmployees,
    cacheEmployeeActivities,
    getCachedEmployees,
    reconcileCachedEmployees,
} from 'providers/EmployeeProvider/EmployeeProvider.cache';
import type { Employee } from 'providers/EmployeeProvider';
import type { EmployeeActivity } from 'providers/EmployeeProvider/employeePresence';

const recent: EmployeeActivity = { status: 'ONLINE', expires_at: 1795000300 };
const older: EmployeeActivity = { status: 'ONLINE', expires_at: recent.expires_at! - 60 };
const employee = (activity = older): Employee => ({
    id: 'a',
    name: 'Employee',
    phone_code: '+91',
    phone: '1234567890',
    permissions: [],
    activity,
});

describe('cached employee presence', () => {
    it('ignores activity for unknown employees instead of creating incomplete cached profiles', async () => {
        await cacheEmployeeActivities('presence-no-stubs', [{ id: 'unknown', activity: recent }]);
        expect(await getCachedEmployees('presence-no-stubs')).toEqual([]);
    });

    it('updates known employees and keeps their profile fields', async () => {
        const owner = 'presence-known';
        await cacheEmployees(owner, [employee()]);
        await cacheEmployeeActivities(owner, [{ id: 'a', activity: recent }]);
        expect(await getCachedEmployees(owner)).toEqual([employee(recent)]);
    });

    it('preserves socket activity across delayed list, detail and partial profile cache writes', async () => {
        const owner = 'presence-delayed';
        await cacheEmployees(owner, [employee()]);
        const writes = [
            cacheEmployeeActivities(owner, [{ id: 'a', activity: recent }]),
            reconcileCachedEmployees(owner, [{ ...employee(), name: 'Updated name' }]),
            cacheEmployee(owner, { id: 'a', activity: older, designation: 'Engineer' }),
            cacheEmployee(owner, { id: 'a', phone: '9876543210' }),
        ];
        await Promise.all(writes);
        expect(await getCachedEmployees(owner)).toEqual([
            { ...employee(recent), name: 'Updated name', designation: 'Engineer', phone: '9876543210' },
        ]);
    });

    it('keeps different signed-in users caches separate', async () => {
        await cacheEmployees('presence-owner-a', [employee()]);
        await cacheEmployees('presence-owner-b', [employee()]);
        await cacheEmployeeActivities('presence-owner-a', [{ id: 'a', activity: recent }]);
        expect((await getCachedEmployees('presence-owner-a'))[0]!.activity).toEqual(recent);
        expect((await getCachedEmployees('presence-owner-b'))[0]!.activity).toEqual(older);
    });
});
