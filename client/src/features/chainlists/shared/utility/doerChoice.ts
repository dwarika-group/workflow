import type { Employee } from 'providers/EmployeeProvider';
import type { DoerChoice } from 'features/chainlists/shared/series/Task.types';

export const EVERYONE = 'EVERYONE';
export const EVERYONE_LABEL = 'Everyone';

export type DoerPick = Employee | typeof EVERYONE | null;

export const toDoerChoice = (pick: DoerPick): DoerChoice =>
    pick === EVERYONE ? { choice: 'EVERYONE' } : pick ? { choice: 'DOER', employee_id: pick.id } : { choice: 'SKIP' };
