import { createEntityCache } from 'services/entityCache';
import type { Employee } from './EmployeeProvider.types';

type EmployeeRecord = Employee & { created_at: number; updated_at: number };

const employeeCache = createEntityCache<Employee, EmployeeRecord>({
    store: 'DataEmployees',
    toRecord: (employee) => employee,
    fromRecord: ({ created_at: _created_at, updated_at: _updated_at, ...employee }) => employee,
});

export const getCachedEmployees = employeeCache.getAll;
export const cacheEmployees = employeeCache.cacheAll;
export const cacheEmployee = employeeCache.cacheOne;
export const reconcileCachedEmployees = employeeCache.reconcile;
