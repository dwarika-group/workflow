import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList } from 'util/list.util';
import { dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems, storeCachedItems } from 'modules/timetables/timetables.cache';
import { invalidateOffice, isHolidayOrWeekClosed } from 'util/office.util';
import {
    toUTCDateOnly,
    toZonedDateKey,
    toZonedUTCDay,
    isInPlanningDateRange,
    PLANNING_DATE_RANGE_MESSAGE,
} from 'util/timezone.util';
import { CLOSURES_LIST_KEY, CLOSURES_LIST_PATTERN, CLOSURE_ITEM_KEY } from './closures.constants';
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
    findClosuresForList,
    updateClosureRow,
} from './closures.model';
import type { ClosureRow } from './closures.model';
import { shapeClosure } from './closures.view';
import { fmtDate } from 'modules/timetables/timetables.view';

const MISSING_CLOSURE = 'Closure no longer exists.';

const dropClosureLists = (): Promise<void> => dropCachedPattern(CLOSURES_LIST_PATTERN);

export const fetchClosures = async (
    page: number = 1,
    order: ListQuery['order'] = 'NEWEST',
    year?: number,
): Promise<ClosureListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: CLOSURES_LIST_KEY(order, year),
        itemKey: CLOSURE_ITEM_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findClosuresForList(order, year);

            return {
                ids: rows.map((c) => c.id),
                rows,
            };
        },
        fetchMissing: findClosuresByIds,
        shape: shapeClosure,
    });

    return {
        closures: items,
        pagination,
    };
};

const purgeClosures = async (ids: string[], found: ClosureRow[]): Promise<ShapedClosure[]> => {
    await deleteManyClosures(ids);
    await Promise.all([dropClosureLists(), dropCachedItems(CLOSURE_ITEM_KEY, ids), invalidateOffice()]);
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

export const createClosures = async (items: CreateClosureItem[], employeeId: string): Promise<CreateClosuresResult> => {
    const entries = items.map((item) => ({ ...item, date: toUTCDateOnly(item.date) }));
    const today = toZonedUTCDay(new Date());
    if (entries.some(({ date }) => !isInPlanningDateRange(date, today))) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);

    await Promise.all(entries.map(({ date }) => ensureClosureOfficeOpen(date)));
    const closures = await createClosuresTx(entries, employeeId);
    const [shapedClosures] = await Promise.all([
        storeCachedItems(CLOSURE_ITEM_KEY, closures, shapeClosure),
        dropClosureLists(),
        invalidateOffice(),
    ]);

    const purgeResults = await Promise.all(
        shapedClosures.map((c) =>
            c.status === 'CLOSED'
                ? purgeLeavesByDate(c.date, 'CLOSED', { includePast: true })
                : Promise.resolve(EMPTY_PURGE),
        ),
    );

    return {
        closures: shapedClosures,
        purgedLeaves: purgeResults.flatMap((r) => r.purged),
        convertedLeaves: purgeResults.flatMap((r) => r.converted),
    };
};

export const deleteClosure = async (id: string): Promise<boolean> => {
    const exists = await findClosureExists(id);

    if (!exists) return false;
    if (exists.date < toZonedUTCDay(new Date())) throw err('Cannot withdraw past closure.', 409);
    if (!(await deleteClosureRow(id))) return false;

    await Promise.all([dropClosureLists(), dropCachedItems(CLOSURE_ITEM_KEY, [id]), invalidateOffice()]);
    return true;
};

export const modifyClosure = async (id: string, data: UpdateClosureBody): Promise<UpdateClosureResult> => {
    const exists = await findClosureExists(id);

    if (!exists) throw err(MISSING_CLOSURE, 409);
    const today = toZonedUTCDay(new Date());
    if (exists.date < today) throw err('Cannot modify past closure.', 409);

    const date = toUTCDateOnly(data.date);
    if (date < today) throw err('Cannot move closure to past.', 409);
    if (!isInPlanningDateRange(date, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);
    await ensureClosureOfficeOpen(date);

    const closure = await updateClosureRow(id, { ...data, date });
    if (!closure) throw err(MISSING_CLOSURE, 409);
    const [[shaped], leaveResult] = await Promise.all([
        storeCachedItems(CLOSURE_ITEM_KEY, [closure], shapeClosure),
        closure.status === 'CLOSED' ? purgeLeavesByDate(fmtDate(closure.date), 'CLOSED') : EMPTY_PURGE,
        exists.date.getTime() !== closure.date.getTime() ? dropClosureLists() : undefined,
        invalidateOffice(),
    ]);

    const { purged: purgedLeaves, converted: convertedLeaves } = leaveResult;

    return { closure: shaped!, purgedLeaves, convertedLeaves };
};
