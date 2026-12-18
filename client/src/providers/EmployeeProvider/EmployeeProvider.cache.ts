import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { jsonEqual } from 'utils/pagination';
import type { Employee } from './EmployeeProvider.types';
import { latestEmployeeActivity } from './employeePresence';

export const EMPLOYEES_STORE: IndexedDbStore = 'ListEmployees';

export type StoredEmployee = Employee & { created_at: number; updated_at: number };

export const fromStoredEmployee = ({ created_at: _created_at, updated_at: _updated_at, ...employee }: StoredEmployee) =>
    employee as Employee;

const toStoredEmployee = (employee: Employee, existing: StoredEmployee | undefined, now: number): StoredEmployee => {
    const next = { ...employee, activity: latestEmployeeActivity(existing?.activity, employee.activity) };
    if (existing && jsonEqual(fromStoredEmployee(existing), next)) return existing;
    return { ...next, created_at: existing?.created_at ?? now, updated_at: now };
};

export const updateStoredEmployees = (ownerId: string, update: (employees: Employee[]) => Employee[]) =>
    updateStoredList<StoredEmployee>(ownerId, EMPLOYEES_STORE, (records) => {
        const byId = new Map(records.map((record) => [record.id, record]));
        const now = Date.now();
        return update(records.map(fromStoredEmployee)).map((employee) =>
            toStoredEmployee(employee, byId.get(employee.id), now),
        );
    });

export const orderEmployees = (employees: Employee[]): Employee[] =>
    [...employees].sort(
        (a, b) =>
            Number(!!a.is_pending) - Number(!!b.is_pending) ||
            (a.registered_on ?? '').localeCompare(b.registered_on ?? '') ||
            a.id.localeCompare(b.id),
    );
