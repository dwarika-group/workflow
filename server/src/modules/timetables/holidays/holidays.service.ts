import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { invalidateOffice } from 'util/office.util';
import { getZonedYear, toZonedUTCDay } from 'util/timezone.util';
import { HOLIDAYS_IDS_KEY, HOLIDAY_KEY } from './holidays.constants';
import { purgeLeavesByDate, EMPTY_PURGE } from 'modules/timetables/leaves/leaves.service';
import { purgeClosuresByDate } from 'modules/timetables/closures/closures.service';
import type { ShapedClosure } from 'modules/timetables/closures/closures.types';
import type { ListQuery, UpdateHolidayBody, HolidayListResult, UpdateHolidayResult } from './holidays.types';
import {
    findFutureHolidayDates,
    findHolidayForUpdate,
    findHolidaysByIds,
    findHolidaysForList,
    updateManyHolidayDatesStatus,
} from './holidays.model';
import { shapeHoliday } from './holidays.view';

export const fetchHolidays = async (
    page: number = 1,
    order: ListQuery['order'] = 'NEWEST',
    year?: number,
): Promise<HolidayListResult> => {
    const currentYear = getZonedYear();
    if (year !== undefined && year > currentYear) return { holidays: [], pagination: EMPTY_PAGE };

    const { items, pagination } = await cacheAsideList({
        idsKey: HOLIDAYS_IDS_KEY(order, currentYear, year),
        itemKey: HOLIDAY_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findHolidaysForList(order, currentYear, year);

            return {
                ids: rows.map((h) => h.id),
                rows,
            };
        },
        fetchMissing: findHolidaysByIds,
        shape: shapeHoliday,
    });

    return {
        holidays: items,
        pagination,
    };
};

export const modifyHoliday = async (id: string, status: UpdateHolidayBody['status']): Promise<UpdateHolidayResult> => {
    const prev = await findHolidayForUpdate(id);

    if (!prev) throw err('Holiday could not be found.', 404);

    const now = new Date();
    const today = toZonedUTCDay(now);
    const nextYear = `${getZonedYear(now) + 1}-01-01`;

    if (prev.date < today) throw err('Cannot modify past holiday.', 409);

    const affected = await findFutureHolidayDates(prev.name_id, today);

    await updateManyHolidayDatesStatus(
        affected.map((h) => h.id),
        status,
    );

    const shapedList = affected.map((h) => shapeHoliday({ ...h, status }));

    const purges = await Promise.all(
        shapedList.map((h) =>
            Promise.all([
                status === 'CLOSED'
                    ? purgeLeavesByDate(h.date, 'CLOSED')
                    : status === 'HALF_DAY'
                      ? purgeLeavesByDate(h.date, 'HALF_DAY')
                      : Promise.resolve(EMPTY_PURGE),
                status === 'CLOSED'
                    ? purgeClosuresByDate(h.date, 'CLOSED')
                    : status === 'HALF_DAY'
                      ? purgeClosuresByDate(h.date, 'HALF_DAY')
                      : Promise.resolve([] as ShapedClosure[]),
            ]),
        ),
    );

    await Promise.all([
        ...shapedList.map((h) => redisRecord.set(HOLIDAY_KEY(h.id), h, jitter(REDIS_TTL))),
        invalidateOffice(),
    ]);

    return {
        holidays: shapedList.filter(({ date }) => date < nextYear),
        purgedLeaves: purges.flatMap(([leaveResult]) => leaveResult.purged),
        convertedLeaves: purges.flatMap(([leaveResult]) => leaveResult.converted),
        purgedClosures: purges.flatMap(([, closures]) => closures),
    };
};
