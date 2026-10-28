import type { CacheAsideListResult } from 'util/list.util';
import type { PurgeLeavesResult } from 'modules/timetables/leaves/leaves.types';
import type { ShapedClosure } from 'modules/timetables/closures/closures.types';
import type { shapeHoliday } from './holidays.view';

export type { HolidayParam, UpdateHolidayBody } from './holidays.validation';
export type { ListQuery } from 'modules/timetables/timetables.validation';

export type ShapedHoliday = ReturnType<typeof shapeHoliday>;

type Pagination = CacheAsideListResult<unknown>['pagination'];

export interface HolidayListResult {
    holidays: ShapedHoliday[];
    pagination: Pagination;
}

export interface UpdateHolidayResult {
    holidays: ShapedHoliday[];
    purgedLeaves: PurgeLeavesResult['purged'];
    convertedLeaves: PurgeLeavesResult['converted'];
    purgedClosures: ShapedClosure[];
}
