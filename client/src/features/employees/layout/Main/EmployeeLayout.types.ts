import type { Employee } from 'providers/EmployeeProvider';

export type DialogTarget =
    { mode: 'create' } | { mode: 'edit'; item: Employee } | { mode: 'view'; item: Employee } | null;
