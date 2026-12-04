import { redisRecord } from 'config/redisRecord.config';
import { redis, jitter, REDIS_TTL, PAGE_SIZE, dropByPattern } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList } from 'util/list.util';
import { invalidateLeave, createCalendar } from 'util/office.util';
import {
    fromZonedWallClock,
    getZonedYear,
    toUTCDateOnly,
    isInPlanningDateRange,
    PLANNING_DATE_RANGE_MESSAGE,
    toZonedDateKey,
    toZonedUTCDay,
} from 'util/timezone.util';
import { LEAVES_IDS_KEY, LEAVES_IDS_ALL_PATTERN, LEAVE_KEY } from './leaves.constants';
import type { LeaveRow } from './leaves.model';
import type {
    ListQuery,
    CreateLeaveItem,
    UpdateLeaveBody,
    LeaveListResult,
    PurgeLeavesResult,
    ShapedLeave,
} from './leaves.types';
import {
    createLeaveRow,
    deleteLeaveRow,
    deleteManyLeaves,
    ensureLeaveDateAvailable,
    findEmployeeBasic,
    findLeaveExists,
    findLeaveIdsByWeekdayAndStatusRaw,
    findLeavesByDateAndStatus,
    findLeavesByIds,
    findLeavesInYear,
    lockLeaveWrites,
    runTransaction,
    updateLeaveRow,
    updateManyLeaveStatus,
} from './leaves.model';
import { shapeLeave } from './leaves.view';

const EMPTY_PURGE: PurgeLeavesResult = { purged: [], converted: [] };

const dropLeavesIdsCache = async (): Promise<void> => {
    await dropByPattern(LEAVES_IDS_ALL_PATTERN);
};

export const fetchLeaves = async (
    page: number = 1,
    order: ListQuery['order'] = 'NEWEST',
    year: number = getZonedYear(),
): Promise<LeaveListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: LEAVES_IDS_KEY(year, order),
        itemKey: LEAVE_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const start = new Date(`${year}-01-01T00:00:00.000Z`);
            const end = new Date(`${year + 1}-01-01T00:00:00.000Z`);
            const rows = await findLeavesInYear(start, end, order);

            return {
                ids: rows.map((l) => l.id),
                rows,
            };
        },
        fetchMissing: findLeavesByIds,
        shape: shapeLeave,
    });

    return {
        leaves: items,
        pagination,
    };
};

const purgeAllLeaves = async (ids: string[], found: LeaveRow[]): Promise<PurgeLeavesResult> => {
    const employeeIds = [...new Set(found.map((l) => l.employee_id))];

    await deleteManyLeaves(ids);
    await Promise.all([
        dropLeavesIdsCache(),
        ...ids.map((id) => redis.del(LEAVE_KEY(id))),
        ...employeeIds.map((eid) => invalidateLeave(eid)),
    ]);

    return { purged: found.map(shapeLeave), converted: [] };
};

const convertAndPurgeLeaves = async (
    convertIds: string[],
    purgeIds: string[],
    toConvert: LeaveRow[],
    toPurge: LeaveRow[],
): Promise<PurgeLeavesResult> => {
    const allEmployeeIds = [...new Set([...toConvert, ...toPurge].map((l) => l.employee_id))];

    await runTransaction(async (tx) => {
        if (convertIds.length > 0) await updateManyLeaveStatus(convertIds, 'HALF_DAY', tx);
        if (purgeIds.length > 0) await deleteManyLeaves(purgeIds, tx);
    });

    const converted = toConvert.map((l) => shapeLeave({ ...l, status: 'HALF_DAY' }));

    await Promise.all([
        dropLeavesIdsCache(),
        ...converted.map((leave) => redisRecord.set(LEAVE_KEY(leave.id), leave, jitter(REDIS_TTL))),
        ...purgeIds.map((id) => redis.del(LEAVE_KEY(id))),
        ...allEmployeeIds.map((eid) => invalidateLeave(eid)),
    ]);

    return { purged: toPurge.map(shapeLeave), converted };
};

export const purgeLeavesByDate = async (
    dateStr: string,
    parentStatus: 'CLOSED' | 'HALF_DAY',
    { includePast = false }: { includePast?: boolean } = {},
): Promise<PurgeLeavesResult> => {
    if (!includePast && dateStr < toZonedDateKey(new Date())) return EMPTY_PURGE;

    const start = new Date(`${dateStr}T00:00:00.000Z`);
    const end = new Date(start);

    end.setUTCDate(end.getUTCDate() + 1);

    if (parentStatus === 'CLOSED') {
        const found = await findLeavesByDateAndStatus(start, end, { in: ['LEAVE', 'HALF_DAY'] });

        if (found.length === 0) return { purged: [], converted: [] };

        return purgeAllLeaves(
            found.map((l) => l.id),
            found,
        );
    }

    const [toConvert, toPurge] = await Promise.all([
        findLeavesByDateAndStatus(start, end, 'LEAVE'),
        findLeavesByDateAndStatus(start, end, 'HALF_DAY'),
    ]);

    if (toConvert.length === 0 && toPurge.length === 0) return { purged: [], converted: [] };

    return convertAndPurgeLeaves(
        toConvert.map((l) => l.id),
        toPurge.map((l) => l.id),
        toConvert,
        toPurge,
    );
};

export const purgeLeavesByWeekday = async (
    day: number,
    parentStatus: 'CLOSED' | 'HALF_DAY',
): Promise<PurgeLeavesResult> => {
    const from = toZonedDateKey(new Date());

    if (parentStatus === 'CLOSED') {
        const [leaveRows, halfDayRows] = await Promise.all([
            findLeaveIdsByWeekdayAndStatusRaw(day, 'LEAVE', from),
            findLeaveIdsByWeekdayAndStatusRaw(day, 'HALF_DAY', from),
        ]);
        const rows = [...leaveRows, ...halfDayRows];

        if (rows.length === 0) return { purged: [], converted: [] };

        const ids = rows.map((r) => r.id);
        return purgeAllLeaves(ids, await findLeavesByIds(ids));
    }

    const [convertRows, purgeRows] = await Promise.all([
        findLeaveIdsByWeekdayAndStatusRaw(day, 'LEAVE', from),
        findLeaveIdsByWeekdayAndStatusRaw(day, 'HALF_DAY', from),
    ]);
    const convertIds = convertRows.map((r) => r.id);
    const purgeIds = purgeRows.map((r) => r.id);

    if (convertIds.length === 0 && purgeIds.length === 0) return { purged: [], converted: [] };

    const [toConvert, toPurge] = await Promise.all([
        convertIds.length > 0 ? findLeavesByIds(convertIds) : Promise.resolve([]),
        purgeIds.length > 0 ? findLeavesByIds(purgeIds) : Promise.resolve([]),
    ]);
    return convertAndPurgeLeaves(convertIds, purgeIds, toConvert, toPurge);
};

const ensureLeaveOfficeOpen = (
    calendar: Awaited<ReturnType<typeof createCalendar>>,
    date: Date,
    status: CreateLeaveItem['status'],
): void => {
    if (status !== 'ON_DUTY' && calendar.officeCloseReason(fromZonedWallClock(date))) {
        throw err(`Office closed on ${date.toISOString().slice(0, 10)}.`, 409);
    }
};

export const createLeaves = async (items: CreateLeaveItem[]): Promise<ShapedLeave[]> => {
    if (items.filter(({ status }) => status === 'ON_DUTY').length > 1) {
        throw err('Submit only one On Duty entry at a time.', 422);
    }
    const entries = items.map((item) => ({ ...item, note: item.note.trim(), date: toUTCDateOnly(item.date) }));
    const today = toZonedUTCDay(new Date());
    if (entries.some(({ date }) => !isInPlanningDateRange(date, today))) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);

    const calendar = await createCalendar();

    const leaves = await runTransaction(async (tx) => {
        await lockLeaveWrites(tx);
        const out: LeaveRow[] = [];
        for (const data of entries) {
            const { date } = data;
            const employee = await findEmployeeBasic(data.employee_id, tx);

            if (!employee) throw err('Employee could not be found.', 404);
            if (employee.deleted_at) throw err('Employee account is deactivated.', 409);

            ensureLeaveOfficeOpen(calendar, date, data.status);
            await ensureLeaveDateAvailable(tx, data);
            const leave = await createLeaveRow(
                {
                    employee_id: data.employee_id,
                    note: data.note,
                    date,
                    status: data.status,
                },
                tx,
            );

            out.push(leave);
        }

        return out;
    });

    const employeeIds = [...new Set(items.map((i) => i.employee_id))];

    await Promise.all([dropLeavesIdsCache(), ...employeeIds.map((id) => invalidateLeave(id))]);

    return leaves.map(shapeLeave);
};

const ensureLeaveOwnership = (ownerId: string | undefined, employeeId: string | undefined): void => {
    if (ownerId !== undefined && ownerId !== employeeId) throw err('Only your own leaves allowed.', 403);
};

export const deleteLeave = async (id: string, ownerId?: string): Promise<void> => {
    const employeeId = await runTransaction(async (tx) => {
        await lockLeaveWrites(tx);
        const exists = await findLeaveExists(id, tx);
        ensureLeaveOwnership(ownerId, exists?.employee_id);
        if (!exists) throw err('Leave could not be found.', 404);
        if (exists.date < toZonedUTCDay(new Date())) throw err('Cannot withdraw past leave.', 409);
        await deleteLeaveRow(id, tx);
        return exists.employee_id;
    });
    await Promise.all([dropLeavesIdsCache(), redis.del(LEAVE_KEY(id)), invalidateLeave(employeeId)]);
};

export const modifyLeave = async (id: string, data: UpdateLeaveBody, ownerId?: string): Promise<ShapedLeave> => {
    ensureLeaveOwnership(ownerId, data.employee_id);
    const date = toUTCDateOnly(data.date);
    const { leave, previousEmployeeId } = await runTransaction(async (tx) => {
        await lockLeaveWrites(tx);
        const exists = await findLeaveExists(id, tx);
        ensureLeaveOwnership(ownerId, exists?.employee_id);
        if (!exists) throw err('Leave could not be found.', 404);
        const today = toZonedUTCDay(new Date());
        if (exists.date < today) throw err('Cannot modify past leave.', 409);
        if (date < today) throw err('Cannot move a leave to a past date.', 409);
        if (!isInPlanningDateRange(date, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);

        const employee = await findEmployeeBasic(data.employee_id, tx);
        if (!employee) throw err('Employee could not be found.', 404);
        if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        if (data.status !== 'ON_DUTY') ensureLeaveOfficeOpen(await createCalendar(), date, data.status);
        const update = { ...data, note: data.note.trim(), date };
        await ensureLeaveDateAvailable(tx, update, id);
        return { leave: await updateLeaveRow(id, update, tx), previousEmployeeId: exists.employee_id };
    });
    const shaped = shapeLeave(leave);

    await Promise.all([
        redisRecord.set(LEAVE_KEY(id), shaped, jitter(REDIS_TTL)),
        dropLeavesIdsCache(),
        invalidateLeave(data.employee_id),
        previousEmployeeId !== data.employee_id ? invalidateLeave(previousEmployeeId) : Promise.resolve(),
    ]);

    return shaped;
};

export const invalidateLeaveIds = dropLeavesIdsCache;

export { EMPTY_PURGE };
