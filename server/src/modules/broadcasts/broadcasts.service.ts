import { searchKeywords } from 'util/search.util';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { BROADCAST_ITEM_KEY, BROADCASTS_LIST_KEY, BROADCASTS_SEARCH_KEY } from './broadcasts.constants';
import type { CreateBody, ListQuery, SearchQuery, ShapedBroadcast, BroadcastListResult } from './broadcasts.types';
import {
    clearBroadcastFrequency,
    createBroadcastRow,
    deleteScheduledBroadcastRow,
    findByIds,
    findForWithdraw,
    findOrderedBroadcastIds,
} from './broadcasts.model';
import { shapeBroadcast } from './broadcasts.view';
import {
    cacheBroadcast,
    invalidateBroadcastLists,
    invalidateBroadcastSchedule,
    invalidateBroadcastSearches,
    refreshBroadcastCache,
} from './broadcasts.cache';

const MISSING_BROADCAST = 'Broadcast no longer exists.';
const ALREADY_SENT = 'Broadcast has already been sent.';

const loadBroadcasts = async (
    page: number,
    order: ListQuery['order'],
    tab: ListQuery['tab'],
    terms?: readonly string[],
): Promise<BroadcastListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: terms ? BROADCASTS_SEARCH_KEY(tab, order, terms) : BROADCASTS_LIST_KEY(tab, order),
        itemKey: BROADCAST_ITEM_KEY,
        page,
        rebuild: async () => ({ ids: await findOrderedBroadcastIds(order, tab, terms), rows: [] }),
        fetchMissing: findByIds,
        shape: shapeBroadcast,
    });
    return { broadcasts: items, pagination };
};

export const listBroadcasts = (page = 1, tab: ListQuery['tab'] = 'scheduled', order: ListQuery['order'] = 'NEW') =>
    loadBroadcasts(page, order, tab);

export const markBroadcastChanged = async (id: string): Promise<void> => {
    await Promise.all([invalidateBroadcastLists(), refreshBroadcastCache(id)]);
};

export const createBroadcast = async (employeeId: string, payload: CreateBody): Promise<ShapedBroadcast> => {
    const { recipients, ...data } = payload;
    const broadcast = await createBroadcastRow(employeeId, recipients, data);
    await Promise.all([invalidateBroadcastLists(), cacheBroadcast(broadcast)]);
    return shapeBroadcast(broadcast);
};

export const withdrawBroadcast = async (id: string): Promise<boolean> => {
    const exists = await findForWithdraw(id);
    if (!exists) return false;
    if (exists.executed_at) throw err(ALREADY_SENT, 409);
    if (!(await deleteScheduledBroadcastRow(id))) {
        if ((await findForWithdraw(id))?.executed_at) throw err(ALREADY_SENT, 409);
        return false;
    }
    await markBroadcastChanged(id);
    return true;
};

export const discontinueBroadcast = async (id: string): Promise<ShapedBroadcast> => {
    const broadcast = await clearBroadcastFrequency(id);
    if (!broadcast) {
        const [current] = await findByIds([id]);
        if (!current) throw err(MISSING_BROADCAST, 404);
        throw err('Broadcast is not repeating.', 409, { data: shapeBroadcast(current) });
    }
    await Promise.all([refreshBroadcastCache(id), invalidateBroadcastSearches(), invalidateBroadcastSchedule()]);
    return shapeBroadcast(broadcast);
};

export const searchBroadcasts = async (
    q: string,
    page = 1,
    tab: SearchQuery['tab'] = 'scheduled',
    order: SearchQuery['order'] = 'NEW',
): Promise<BroadcastListResult> => {
    const terms = searchKeywords(q);
    return terms.length ? loadBroadcasts(page, order, tab, terms) : { broadcasts: [], pagination: EMPTY_PAGE };
};
