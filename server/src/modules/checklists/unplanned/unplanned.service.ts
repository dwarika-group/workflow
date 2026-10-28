import { buildYearWhere } from 'util/search.util';
import { UNPLANNED_IDS_KEY } from 'modules/checklists/checklists.constants';
import { fetchCachedTaskList, searchChecklistTasks } from 'modules/checklists/checklists.cache';
import { findUnplannedTasks } from './unplanned.model';
import { shapeUnplanned } from './unplanned.view';
import type { UnplannedListResult, UnplannedSearchResult, SearchQuery } from './unplanned.types';

export const fetchUnplanned = (employeeId: string, page: number = 1): Promise<UnplannedListResult> =>
    fetchCachedTaskList(UNPLANNED_IDS_KEY(employeeId), page, () => findUnplannedTasks(employeeId), shapeUnplanned);

export const searchUnplanned = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    year: number | null = null,
): Promise<UnplannedSearchResult> => {
    const where = { doer_id: employeeId, repeating_id: null, ...buildYearWhere(year, 'planned_at') };
    return searchChecklistTasks(employeeId, 'unplanned', where, q, page, order, year, shapeUnplanned);
};
