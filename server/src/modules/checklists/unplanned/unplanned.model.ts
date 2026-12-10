import { findTaskIdsByWhere } from 'modules/checklists/checklists.model';

export const findUnplannedTaskIds = (employeeId: string, order: string): Promise<string[]> =>
    findTaskIdsByWhere({ doer_id: employeeId, repeating_id: null, verified_at: null }, order);
