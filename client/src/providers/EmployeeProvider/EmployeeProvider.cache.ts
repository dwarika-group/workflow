import { createEntityCache } from 'services/entityCache';
import type { Employee } from './EmployeeProvider.types';
import { applyEmployeeActivities, latestEmployeeActivity, preserveEmployeeActivities } from './employeePresence';
import type { EmployeeActivityUpdate } from './employeePresence';

type EmployeeRecord = Employee & { created_at: number; updated_at: number };

const employeeCache = createEntityCache<Employee, EmployeeRecord>({
    store: 'DataEmployees',
    toRecord: (employee) => employee,
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, ...employee }) => employee,
});

// Serialize employee cache writes so late HTTP responses cannot undo socket activity.
let pendingWrite: Promise<void> = Promise.resolve();
const write = (operation: () => Promise<void>): Promise<void> => {
    pendingWrite = pendingWrite.then(operation, operation);
    return pendingWrite;
};

export const getCachedEmployees = (ownerId: string): Promise<Employee[]> =>
    pendingWrite.then(() => employeeCache.getAll(ownerId));

export const cacheEmployees = (ownerId: string, employees: Employee[]): Promise<void> =>
    write(async () => {
        const cached = await employeeCache.getAll(ownerId);
        await employeeCache.cacheAll(ownerId, preserveEmployeeActivities(cached, employees));
    });

export const cacheEmployee = (ownerId: string, employee: Partial<Employee> & { id: string }): Promise<void> =>
    write(async () => {
        const cached = (await employeeCache.getAll(ownerId)).find((item) => item.id === employee.id);
        await employeeCache.cacheOne(ownerId, {
            ...employee,
            activity: latestEmployeeActivity(cached?.activity, employee.activity),
        });
    });

export const reconcileCachedEmployees = (ownerId: string, employees: Employee[]): Promise<void> =>
    write(async () => {
        const cached = await employeeCache.getAll(ownerId);
        await employeeCache.reconcile(ownerId, preserveEmployeeActivities(cached, employees));
    });

export const cacheEmployeeActivities = (ownerId: string, updates: EmployeeActivityUpdate[]): Promise<void> =>
    write(async () => {
        const cached = await employeeCache.getAll(ownerId);
        const next = applyEmployeeActivities(cached, updates);
        // Presence snapshots do not contain enough data to create employee records.
        if (next !== cached)
            await employeeCache.cacheAll(
                ownerId,
                next.filter((employee, i) => employee !== cached[i]),
            );
    });
