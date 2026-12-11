import type { Prisma } from '@prisma/client';
import { redis, dropByPattern } from 'config/cache.config';
import { matchesSearch, buildYearWhere, getDateTokens, searchKeywords } from 'util/search.util';
import { getZonedYear } from 'util/timezone.util';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import {
    IDS_ALL_PATTERN,
    BROADCAST_KEY,
    BROADCAST_SCHEDULE_REVISION,
    REDIS_TTL,
    PAGE_SIZE,
    SEARCH_IDS_KEY,
    SEARCH_ALL_PATTERN,
    IDS_KEY,
} from './broadcasts.constants';
import type { CreateBody, ListQuery, SearchQuery, ShapedBroadcast, BroadcastListResult } from './broadcasts.types';
import {
    BroadcastSearchRow,
    createBroadcastRow,
    deleteBroadcastRow,
    findAllInYear,
    findByIds,
    findForSearch,
    findForWithdraw,
    findOrderedIdsRaw,
    updateBroadcastFrequency,
} from './broadcasts.model';
import { shapeBroadcast } from './broadcasts.view';

const invalidateIds = async (): Promise<void> => {
    await dropByPattern(IDS_ALL_PATTERN);
};
const invalidateBroadcast = (id: string) => redis.del(BROADCAST_KEY(id));
const dropSearchCache = async (): Promise<void> => {
    await dropByPattern(SEARCH_ALL_PATTERN);
};

export const listBroadcasts = async (
    page: ListQuery['page'] = 1,
    order: ListQuery['order'] = 'NEWEST',
    year: number = getZonedYear(),
): Promise<BroadcastListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: IDS_KEY(year, order),
        itemKey: BROADCAST_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const startDate = new Date(`${year}-01-01T00:00:00.000Z`);
            const endDate = new Date(`${year + 1}-01-01T00:00:00.000Z`);
            const [orderedRows, all] = await Promise.all([
                findOrderedIdsRaw(startDate, endDate, order),
                findAllInYear(startDate, endDate),
            ]);
            return { ids: orderedRows.map((r) => r.id), rows: all };
        },
        fetchMissing: findByIds,
        shape: shapeBroadcast,
    });
    return { broadcasts: items, pagination };
};

export const createBroadcast = async (employeeId: string, payload: CreateBody): Promise<ShapedBroadcast> => {
    const { recipients, ...data } = payload;
    const broadcast = await createBroadcastRow(employeeId, recipients, data);
    await Promise.all([invalidateIds(), dropSearchCache(), redis.del(BROADCAST_SCHEDULE_REVISION)]);
    return shapeBroadcast(broadcast);
};

export const withdrawBroadcast = async (id: string): Promise<void> => {
    const exists = await findForWithdraw(id);

    if (!exists) throw err('Broadcast could not be found.', 404);
    if (exists.executed_at) throw err('Broadcast has already been sent.', 409);

    await deleteBroadcastRow(id);
    await Promise.all([
        invalidateIds(),
        invalidateBroadcast(id),
        dropSearchCache(),
        redis.del(BROADCAST_SCHEDULE_REVISION),
    ]);
};

export const discontinueBroadcast = async (id: string): Promise<ShapedBroadcast> => {
    const exists = await findForWithdraw(id);

    if (!exists) throw err('Broadcast could not be found.', 404);
    if (!exists.frequency) throw err('Broadcast is not repeating.', 409);

    const broadcast = await updateBroadcastFrequency(id);
    await Promise.all([
        invalidateIds(),
        invalidateBroadcast(id),
        dropSearchCache(),
        redis.del(BROADCAST_SCHEDULE_REVISION),
    ]);
    return shapeBroadcast(broadcast);
};

const matchesBroadcastRaw = (b: BroadcastSearchRow, term: readonly string[]): boolean => {
    const dateVal = b.executed_at ?? b.scheduled_at;
    return matchesSearch(
        term,
        b.message,
        b.employee.name,
        b.employee.designation ?? '',
        b.employee.department ?? '',
        b.employee.phone ?? '',
        b.employee.email ?? '',
        b.recipients.flatMap(({ employee }) => [employee.name, employee.designation, employee.department]),
        dateVal ? getDateTokens(dateVal) : null,
    );
};

export const searchBroadcasts = async (
    q: string,
    page: SearchQuery['page'] = 1,
    tab: SearchQuery['tab'] = 'all',
    order: SearchQuery['order'] = 'NEWEST',
    year: number | null = null,
): Promise<BroadcastListResult> => {
    const term = searchKeywords(q);
    if (!term.length) return { broadcasts: [], pagination: EMPTY_PAGE };

    const { items, pagination } = await cacheAsideList({
        idsKey: SEARCH_IDS_KEY(JSON.stringify(term), tab, order, year),
        itemKey: BROADCAST_KEY,
        page,
        pageSize: PAGE_SIZE,
        ttl: REDIS_TTL,
        rebuild: async () => {
            const where: Prisma.BroadcastMessageWhereInput = { ...buildYearWhere(year) };
            if (tab === 'scheduled') where.executed_at = null;
            else if (tab === 'sent') where.executed_at = { not: null };
            const all = await findForSearch(where);
            const matched = all.filter((b) => matchesBroadcastRaw(b, term));
            matched.sort((a, b) => {
                const aDate = new Date(a.executed_at ?? a.scheduled_at ?? a.created_at).getTime();
                const bDate = new Date(b.executed_at ?? b.scheduled_at ?? b.created_at).getTime();
                return order === 'OLDEST' ? aDate - bDate : bDate - aDate;
            });
            return { ids: matched.map((b) => b.id), rows: all };
        },
        fetchMissing: findByIds,
        shape: shapeBroadcast,
    });
    return { broadcasts: items, pagination };
};

export const invalidateBroadcastIds = invalidateIds;
export const dropBroadcastSearchCache = dropSearchCache;
