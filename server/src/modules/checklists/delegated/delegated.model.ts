import { buildYearWhere } from 'util/search.util';
import { delegatedChecklistTaskWhere, findTasksByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export const findDelegatedTasks = (employeeId: string, order: string, year?: number): Promise<TaskRow[]> =>
    findTasksByWhere({ ...delegatedChecklistTaskWhere(employeeId), ...buildYearWhere(year, 'planned_at') }, order);
