import type { CacheAsideListResult } from 'util/list.util';
import type { PurgeLeavesResult } from 'modules/timetables/leaves/leaves.types';
import type { shapeClosure } from './closures.view';

export type { ListQuery } from 'modules/timetables/timetables.validation';
export type { ClosureParam, CreateClosureItem, CreateClosureBody, UpdateClosureBody } from './closures.validation';

export type ShapedClosure = ReturnType<typeof shapeClosure>;

type Pagination = CacheAsideListResult<unknown>['pagination'];

export interface ClosureListResult {
    closures: ShapedClosure[];
    pagination: Pagination;
}

export interface CreateClosuresResult {
    closures: ShapedClosure[];
    purgedLeaves: PurgeLeavesResult['purged'];
    convertedLeaves: PurgeLeavesResult['converted'];
}

export interface UpdateClosureResult {
    closure: ShapedClosure;
    purgedLeaves: PurgeLeavesResult['purged'];
    convertedLeaves: PurgeLeavesResult['converted'];
}
