import type { CacheAsideListResult } from 'util/list.util';
import type { PurgeLeavesResult } from 'modules/timetables/leaves/leaves.types';
import type { ShapedClosure } from 'modules/timetables/closures/closures.types';
import type { shapeWeek } from './weeks.view';

export type { DayParam, UpdateWeekBody } from './weeks.validation';

export type ShapedWeek = ReturnType<typeof shapeWeek>;

type Pagination = CacheAsideListResult<unknown>['pagination'];

export interface WeekListResult {
    weeks: ShapedWeek[];
    pagination: Pagination;
}

export interface UpdateWeekResult {
    week: ShapedWeek;
    purgedLeaves: PurgeLeavesResult['purged'];
    convertedLeaves: PurgeLeavesResult['converted'];
    purgedClosures: ShapedClosure[];
}
