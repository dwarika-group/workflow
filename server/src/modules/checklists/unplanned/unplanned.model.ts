import { buildYearWhere } from 'util/search.util';
import { findTasksByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export const findUnplannedTasks = (employeeId: string, order: string, year?: number): Promise<TaskRow[]> =>
    findTasksByWhere(
        { doer_id: employeeId, repeating_id: null, verified_at: null, ...buildYearWhere(year, 'planned_at') },
        order,
    );
