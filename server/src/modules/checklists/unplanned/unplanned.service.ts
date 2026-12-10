import { UNPLANNED_LIST_REVISION_KEY } from 'modules/checklists/checklists.constants';
import { fetchFilteredTaskList, searchChecklistTasks } from 'modules/checklists/checklists.cache';
import { findUnplannedTaskIds } from './unplanned.model';
import { shapeUnplanned } from './unplanned.view';
import type { UnplannedListResult, UnplannedSearchResult, SearchQuery } from './unplanned.types';

export const fetchUnplanned = (
    employeeId: string,
    page = 1,
    order: SearchQuery['order'] = 'OLDEST',
): Promise<UnplannedListResult> =>
    fetchFilteredTaskList(
        UNPLANNED_LIST_REVISION_KEY(employeeId),
        page,
        order,
        () => findUnplannedTaskIds(employeeId, order),
        shapeUnplanned,
    );

export const searchUnplanned = (
    employeeId: string,
    q: string,
    page: number = 1,
    order: SearchQuery['order'] = 'NEWEST',
    taskId?: string,
): Promise<UnplannedSearchResult> =>
    searchChecklistTasks(employeeId, 'unplanned', q, page, order, shapeUnplanned, taskId);
