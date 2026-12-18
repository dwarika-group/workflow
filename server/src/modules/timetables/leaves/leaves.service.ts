import { REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { err } from 'util/errors.util';
import { cacheAsideList } from 'util/list.util';
import { dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems, storeCachedItems } from 'modules/timetables/timetables.cache';
import { invalidateLeave, createCalendar } from 'util/office.util';
import {
    fromZonedWallClock,
    toUTCDateOnly,
    isInPlanningDateRange,
    PLANNING_DATE_RANGE_MESSAGE,
    toZonedDateKey,
    toZonedUTCDay,
} from 'util/timezone.util';
import { LEAVES_LIST_KEY, LEAVES_LIST_PATTERN, LEAVE_ITEM_KEY } from './leaves.constants';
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
    findLeavesForList,
    lockLeaveWrites,
    runTransaction,
    updateLeaveRow,
    updateManyLeaveStatus,
} from './leaves.model';
import { shapeLeave } from './leaves.view';

const MISSING_EMPLOYEE = 'Employee no longer exists.';

const EMPTY_PURGE: PurgeLeavesResult = { purged: [], converted: [] };

const dropLeaveLists = (): Promise<void> => dropCachedPattern(LEAVES_LIST_PATTERN);

const invalidateLeaveEmployees = (rows: readonly { employee_id: string }[]) =>
    Promise.all([...new Set(rows.map(({ employee_id }) => employee_id))].map((id) => invalidateLeave(id)));

export const fetchLeaves = async (
    page: number = 1,
    order: ListQuery['order'] = 'NEWEST',
    year?: number,
): Promise<LeaveListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: LEAVES_LIST_KEY(order, year),
        itemKey: LEAVE_ITEM_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const rows = await findLeavesForList(order, year);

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
    await deleteManyLeaves(ids);
    await Promise.all([dropLeaveLists(), dropCachedItems(LEAVE_ITEM_KEY, ids), invalidateLeaveEmployees(found)]);

    return { purged: found.map(shapeLeave), converted: [] };
};

const convertAndPurgeLeaves = async (
    convertIds: string[],
    purgeIds: string[],
    toConvert: LeaveRow[],
    toPurge: LeaveRow[],
): Promise<PurgeLeavesResult> => {
    await runTransaction(async (tx) => {
        if (convertIds.length > 0) await updateManyLeaveStatus(convertIds, 'HALF_DAY', tx);
        if (purgeIds.length > 0) await deleteManyLeaves(purgeIds, tx);
    });

    const [converted] = await Promise.all([
        storeCachedItems(
            LEAVE_ITEM_KEY,
            toConvert.map((l) => ({ ...l, status: 'HALF_DAY' as const })),
            shapeLeave,
        ),
        purgeIds.length > 0 ? dropLeaveLists() : undefined,
        dropCachedItems(LEAVE_ITEM_KEY, purgeIds),
        invalidateLeaveEmployees([...toConvert, ...toPurge]),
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

        if (found.length === 0) return EMPTY_PURGE;

        return purgeAllLeaves(
            found.map((l) => l.id),
            found,
        );
    }

    const [toConvert, toPurge] = await Promise.all([
        findLeavesByDateAndStatus(start, end, 'LEAVE'),
        findLeavesByDateAndStatus(start, end, 'HALF_DAY'),
    ]);

    if (toConvert.length === 0 && toPurge.length === 0) return EMPTY_PURGE;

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

        if (rows.length === 0) return EMPTY_PURGE;

        const ids = rows.map((r) => r.id);
        return purgeAllLeaves(ids, await findLeavesByIds(ids));
    }

    const [convertRows, purgeRows] = await Promise.all([
        findLeaveIdsByWeekdayAndStatusRaw(day, 'LEAVE', from),
        findLeaveIdsByWeekdayAndStatusRaw(day, 'HALF_DAY', from),
    ]);
    const convertIds = convertRows.map((r) => r.id);
    const purgeIds = purgeRows.map((r) => r.id);

    if (convertIds.length === 0 && purgeIds.length === 0) return EMPTY_PURGE;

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

            if (!employee) throw err(MISSING_EMPLOYEE, 409);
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

    const [shaped] = await Promise.all([
        storeCachedItems(LEAVE_ITEM_KEY, leaves, shapeLeave),
        dropLeaveLists(),
        invalidateLeaveEmployees(leaves),
    ]);

    return shaped;
};

const ensureLeaveOwnership = (ownerId: string | undefined, employeeId: string | undefined): void => {
    if (ownerId !== undefined && ownerId !== employeeId) throw err('Only your own leaves allowed.', 403);
};

export const deleteLeave = async (id: string, ownerId?: string): Promise<boolean> => {
    const employeeId = await runTransaction(async (tx) => {
        await lockLeaveWrites(tx);
        const exists = await findLeaveExists(id, tx);
        if (!exists) return null;
        ensureLeaveOwnership(ownerId, exists.employee_id);
        if (exists.date < toZonedUTCDay(new Date())) throw err('Cannot withdraw past leave.', 409);
        await deleteLeaveRow(id, tx);
        return exists.employee_id;
    });
    if (!employeeId) return false;
    await Promise.all([dropLeaveLists(), dropCachedItems(LEAVE_ITEM_KEY, [id]), invalidateLeave(employeeId)]);
    return true;
};

export const modifyLeave = async (id: string, data: UpdateLeaveBody, ownerId?: string): Promise<ShapedLeave> => {
    ensureLeaveOwnership(ownerId, data.employee_id);
    const date = toUTCDateOnly(data.date);
    const { leave, previous } = await runTransaction(async (tx) => {
        await lockLeaveWrites(tx);
        const exists = await findLeaveExists(id, tx);
        if (!exists) throw err('Leave no longer exists.', 409);
        ensureLeaveOwnership(ownerId, exists.employee_id);
        const today = toZonedUTCDay(new Date());
        if (exists.date < today) throw err('Cannot modify past leave.', 409);
        if (date < today) throw err('Cannot move leave to past.', 409);
        if (!isInPlanningDateRange(date, today)) throw err(PLANNING_DATE_RANGE_MESSAGE, 422);

        const employee = await findEmployeeBasic(data.employee_id, tx);
        if (!employee) throw err(MISSING_EMPLOYEE, 409);
        if (employee.deleted_at) throw err('Employee account is deactivated.', 409);
        if (data.status !== 'ON_DUTY') ensureLeaveOfficeOpen(await createCalendar(), date, data.status);
        const update = { ...data, note: data.note.trim(), date };
        await ensureLeaveDateAvailable(tx, update, id);
        return { leave: await updateLeaveRow(id, update, tx), previous: exists };
    });

    const [[shaped]] = await Promise.all([
        storeCachedItems(LEAVE_ITEM_KEY, [leave], shapeLeave),
        previous.date.getTime() !== leave.date.getTime() ? dropLeaveLists() : undefined,
        invalidateLeaveEmployees([leave, previous]),
    ]);

    return shaped!;
};

export { EMPTY_PURGE };
