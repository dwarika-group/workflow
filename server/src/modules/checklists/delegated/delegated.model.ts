import { delegatedChecklistTaskWhere, findTasksByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export const findDelegatedTasks = (employeeId: string): Promise<TaskRow[]> =>
    findTasksByWhere(delegatedChecklistTaskWhere(employeeId));
