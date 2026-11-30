import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { cacheAsideList } from 'util/list.util';
import { invalidateOffice } from 'util/office.util';
import { WEEKS_IDS_KEY, WEEK_KEY } from './weeks.constants';
import { purgeLeavesByWeekday, EMPTY_PURGE } from 'modules/timetables/leaves/leaves.service';
import { purgeClosuresByWeekday } from 'modules/timetables/closures/closures.service';
import type { ShapedClosure } from 'modules/timetables/closures/closures.types';
import type { UpdateWeekBody, WeekListResult, UpdateWeekResult } from './weeks.types';
import { findAllWeeks, findWeeksByIds, updateWeekRow } from './weeks.model';
import { shapeWeek } from './weeks.view';

export const fetchWeeks = async (page: number = 1): Promise<WeekListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: WEEKS_IDS_KEY,
        itemKey: WEEK_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findAllWeeks();

            return {
                ids: rows.map((w) => w.id),
                rows,
            };
        },
        fetchMissing: findWeeksByIds,
        shape: shapeWeek,
    });

    return {
        weeks: items,
        pagination,
    };
};

export const modifyWeek = async (day: number, status: UpdateWeekBody['status']): Promise<UpdateWeekResult> => {
    const week = await updateWeekRow(day, status);
    const shaped = shapeWeek(week);

    const [leaveResult, purgedClosures] = await Promise.all([
        status === 'CLOSED'
            ? purgeLeavesByWeekday(day, 'CLOSED')
            : status === 'HALF_DAY'
              ? purgeLeavesByWeekday(day, 'HALF_DAY')
              : Promise.resolve(EMPTY_PURGE),
        status === 'CLOSED'
            ? purgeClosuresByWeekday(day, 'CLOSED')
            : status === 'HALF_DAY'
              ? purgeClosuresByWeekday(day, 'HALF_DAY')
              : Promise.resolve([] as ShapedClosure[]),
        redisRecord.set(WEEK_KEY(week.id), shaped, jitter(REDIS_TTL)),
        invalidateOffice(),
    ]);

    const { purged: purgedLeaves, converted: convertedLeaves } = leaveResult;

    return {
        week: shaped,
        purgedLeaves,
        convertedLeaves,
        purgedClosures,
    };
};
