import { delegatedChecklistTaskWhere, findTaskIdsByWhere } from 'modules/checklists/checklists.model';

export const findDelegatedTaskIds = (employeeId: string, order: string): Promise<string[]> =>
    findTaskIdsByWhere({ ...delegatedChecklistTaskWhere(employeeId) }, order);
