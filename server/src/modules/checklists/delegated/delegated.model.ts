import { findTasksByWhere } from 'modules/checklists/checklists.model';
import type { TaskRow } from 'modules/checklists/checklists.model';

export const findDelegatedTasks = (employeeId: string): Promise<TaskRow[]> =>
    findTasksByWhere({ assigner_id: employeeId, doer_id: { not: employeeId }, verified_at: null });
