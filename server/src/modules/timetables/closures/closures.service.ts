import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, REDIS_TTL, PAGE_SIZE, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList } from 'util/list.util';
import { invalidateOffice, isHolidayOrWeekClosed } from 'util/office.util';
import {
    toUTCDateOnly,
    getZonedYear,
    toZonedDateKey,
    toZonedUTCDay,
    isInPlanningDateRange,
    PLANNING_DATE_RANGE_MESSAGE,
} from 'util/timezone.util';
import { CLOSURES_IDS_KEY, CLOSURES_IDS_ALL_PATTERN, CLOSURE_KEY } from './closures.constants';
import { purgeLeavesByDate, EMPTY_PURGE } from 'modules/timetables/leaves/leaves.service';
import type {
    ListQuery,
    CreateClosureItem,
    UpdateClosureBody,
    ClosureListResult,
    ShapedClosure,
    CreateClosuresResult,
    UpdateClosureResult,
} from './closures.types';
import {
    createClosuresTx,
    deleteClosureRow,
    deleteManyClosures,
    findClosureExists,
    findClosureIdsByWeekdayAndStatusRaw,
    findClosureIdsByWeekdayRaw,
    findClosuresByDateAndStatus,
    findClosuresByIds,
    findClosuresInYear,
    updateClosureRow,
} from './closures.model';
import type { ClosureRow } from './closures.model';
import { shapeClosure } from './closures.view';

export const dropClosuresIdsCache = async (): Promise<void> => {
    await dropByPattern(CLOSURES_IDS_ALL_PATTERN);
};

export const fetchClosures = async (
    page: number = 1,
    order: ListQuery['order'] = 'NEWEST',
    year: number = getZonedYear(),
): Promise<ClosureListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: CLOSURES_IDS_KEY(year, order),
        itemKey: CLOSURE_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const start = new Date(`${year}-01-01T00:00:00.000Z`);
            const end = new Date(`${year + 1}-01-01T00:00:00.000Z`);
            const rows = await findClosuresInYear(start, end, order);

            return {
                ids: rows.map((c) => c.id),
                rows,
            };
        },
        fetchMissing: findClosuresByIds,
        shape: shapeClosure,
    });

    return {
        closures: items.map((item) => ({ ...item, employee_id: item.employee_id ?? null })),
        pagination,
    };
};

const purgeClosures = async (ids: string[], found: ClosureRow[]): Promise<ShapedClosure[]> => {
    await deleteManyClosures(ids);
    await Promise.all([dropClosuresIdsCache(), ...ids.map((id) => redis.del(CLOSURE_KEY(id))), invalidateOffice()]);
    return found.map(shapeClosure);
};

export const purgeClosuresByDate = async (
    dateStr: string,
    parentStatus: 'CLOSED' | 'HALF_DAY',
): Promise<ShapedClosure[]> => {
    if (dateStr < toZonedDateKey(new Date())) return [];

    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(start);

    end.setUTCDate(end.getUTCDate() + 1);

    const statusFilter =
        parentStatus === 'CLOSED' ? { in: ['CLOSED', 'HALF_DAY'] as ('CLOSED' | 'HALF_DAY')[] } : 'HALF_DAY';
    const found = await findClosuresByDateAndStatus(start, end, statusFilter);

    if (found.length === 0) return [];

    return purgeClosures(
        found.map((c) => c.id),
        found,
    );
};

export const purgeClosuresByWeekday = async (
    day: number,
    parentStatus: 'CLOSED' | 'HALF_DAY',
): Promise<ShapedClosure[]> => {
    const from = toZonedDateKey(new Date());
    const rows =
        parentStatus === 'CLOSED'
            ? await findClosureIdsByWeekdayRaw(day, from)
            : await findClosureIdsByWeekdayAndStatusRaw(day, 'HALF_DAY', from);

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    return purgeClosures(ids, await findClosuresByIds(ids));
};

const ensureClosureOfficeOpen = async (date: Date): Promise<void> => {
    const { closed } = await isHolidayOrWeekClosed(date);
    if (closed) throw err(`Office already closed on ${date.toISOString().slice(0, 10)}.`, 409);
};

export const createClosures = async (
    items: CreateClosureItem[],
    employeeId: string | null = null,
): Promise<CreateClosuresResult> => {
    const entries = items.map((item) => ({ ...item, date: toUTCDateOnly(item.date) }));
    const today = toZonedUTCDay(new Date());
    if (entries.some(({ date }) => !isInPlanningDateRange(date, today))) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);

    await Promise.all(entries.map(({ date }) => ensureClosureOfficeOpen(date)));
    const closures = await createClosuresTx(entries, employeeId);
    const shapedClosures = closures.map(shapeClosure);

    const purgeResults = await Promise.all(
        shapedClosures.map((c) =>
            c.status === 'CLOSED' || c.status === 'HALF_DAY'
                ? purgeLeavesByDate(c.date, c.status, { includePast: c.status === 'CLOSED' })
                : Promise.resolve(EMPTY_PURGE),
        ),
    );

    await Promise.all([dropClosuresIdsCache(), invalidateOffice()]);

    return {
        closures: shapedClosures,
        purgedLeaves: purgeResults.flatMap((r) => r.purged),
        convertedLeaves: purgeResults.flatMap((r) => r.converted),
    };
};

export const deleteClosure = async (id: string): Promise<void> => {
    const exists = await findClosureExists(id);

    if (!exists) throw err('Closure could not be found.', 404);
    if (exists.date < toZonedUTCDay(new Date())) throw err('Cannot withdraw past closure.', 409);

    await deleteClosureRow(id);
    await Promise.all([dropClosuresIdsCache(), redis.del(CLOSURE_KEY(id)), invalidateOffice()]);
};

export const modifyClosure = async (id: string, data: UpdateClosureBody): Promise<UpdateClosureResult> => {
    const exists = await findClosureExists(id);

    if (!exists) throw err('Closure could not be found.', 404);
    const today = toZonedUTCDay(new Date());
    if (exists.date < today) throw err('Cannot modify past closure.', 409);

    const date = toUTCDateOnly(data.date);
    if (date < today) throw err('Cannot move a closure to a past date.', 409);
    if (!isInPlanningDateRange(date, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);
    await ensureClosureOfficeOpen(date);

    const closure = await updateClosureRow(id, { ...data, date });
    const shaped = shapeClosure(closure);

    const [leaveResult] = await Promise.all([
        shaped.status === 'CLOSED'
            ? purgeLeavesByDate(shaped.date, 'CLOSED')
            : shaped.status === 'HALF_DAY'
              ? purgeLeavesByDate(shaped.date, 'HALF_DAY')
              : Promise.resolve(EMPTY_PURGE),
        redisRecord.set(CLOSURE_KEY(id), shaped, jitter(REDIS_TTL)),
        dropClosuresIdsCache(),
        invalidateOffice(),
    ]);

    const { purged: purgedLeaves, converted: convertedLeaves } = leaveResult;

    return { closure: shaped, purgedLeaves, convertedLeaves };
};
