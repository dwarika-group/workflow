import type { CacheAsideListResult } from 'util/list.util';
import type { shapeLeave } from './leaves.view';

export type { ListQuery } from 'modules/timetables/timetables.validation';
export type { LeaveParam, CreateLeaveItem, CreateLeaveBody, UpdateLeaveBody } from './leaves.validation';

export type ShapedLeave = ReturnType<typeof shapeLeave>;

type Pagination = CacheAsideListResult<unknown>['pagination'];

export interface LeaveListResult {
    leaves: ShapedLeave[];
    pagination: Pagination;
}

export interface PurgeLeavesResult {
    purged: ShapedLeave[];
    converted: ShapedLeave[];
}
