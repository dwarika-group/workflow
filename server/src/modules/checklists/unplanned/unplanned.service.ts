import { buildYearWhere } from 'util/search.util';
import { UNPLANNED_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { fetchFilteredTaskList, searchChecklistTasks } from 'modules/checklists/checklists.cache';
import { findUnplannedTasks } from './unplanned.model';
import { shapeUnplanned } from './unplanned.view';
import type { UnplannedListResult, UnplannedSearchResult, SearchQuery } from './unplanned.types';

export const fetchUnplanned = (
    employeeId: string,
    page = 1,
    order: SearchQuery['order'] = 'OLDEST',
    year?: number,
): Promise<UnplannedListResult> =>
    fetchFilteredTaskList(
        UNPLANNED_LIST_REVISION_KEY(employeeId),
        page,
        order,
        year,
        () => findUnplannedTasks(employeeId, order, year),
        shapeUnplanned,
    );

export const searchUnplanned = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    year: number | null = null,
    taskId?: string,
): Promise<UnplannedSearchResult> => {
    const where = { doer_id: employeeId, repeating_id: null, ...buildYearWhere(year, 'planned_at') };
    return searchChecklistTasks(employeeId, 'unplanned', where, q, page, order, year, shapeUnplanned, taskId);
};
