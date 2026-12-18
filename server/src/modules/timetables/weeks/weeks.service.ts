import { cacheAsideList } from 'util/list.util';
import { invalidateOffice } from 'util/office.util';
import { storeCachedItems } from 'util/cacheItems.util';
import { WEEKS_LIST_KEY, WEEK_ITEM_KEY } from './weeks.constants';
import { purgeLeavesByWeekday, EMPTY_PURGE } from 'modules/timetables/leaves/leaves.service';
import { purgeClosuresByWeekday } from 'modules/timetables/closures/closures.service';
import type { UpdateWeekBody, WeekListResult, UpdateWeekResult } from './weeks.types';
import { findAllWeeks, findWeeksByIds, updateWeekRow } from './weeks.model';
import { shapeWeek } from './weeks.view';

export const fetchWeeks = async (page: number = 1): Promise<WeekListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: WEEKS_LIST_KEY,
        itemKey: WEEK_ITEM_KEY,
        page,
        rebuild: () => findAllWeeks(),
        fetchMissing: findWeeksByIds,
        shape: shapeWeek,
    });

    return { weeks: items, pagination };
};

export const modifyWeek = async (day: number, status: UpdateWeekBody['status']): Promise<UpdateWeekResult> => {
    const week = await updateWeekRow(day, status);
    const restricted = status === 'OPEN' ? null : status;

    const [[shaped], leaveResult, purgedClosures] = await Promise.all([
        storeCachedItems(WEEK_ITEM_KEY, [week], shapeWeek),
        restricted ? purgeLeavesByWeekday(day, restricted) : EMPTY_PURGE,
        restricted ? purgeClosuresByWeekday(day, restricted) : [],
        invalidateOffice(),
    ]);

    return {
        week: shaped!,
        purgedLeaves: leaveResult.purged,
        convertedLeaves: leaveResult.converted,
        purgedClosures,
    };
};
