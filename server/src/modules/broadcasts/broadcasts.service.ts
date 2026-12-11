import { getCacheRevision, redis } from 'config/cache.config';
import { searchKeywords } from 'util/search.util';
import { err } from 'util/errors.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import {
    BROADCAST_KEY,
    BROADCAST_LIST_REVISION,
    BROADCAST_PEOPLE_SEARCH_REVISION,
    BROADCAST_SCHEDULE_REVISION,
    IDS_KEY,
    SEARCH_IDS_KEY,
} from './broadcasts.constants';
import type { CreateBody, ListQuery, SearchQuery, ShapedBroadcast, BroadcastListResult } from './broadcasts.types';
import {
    createBroadcastRow,
    deleteBroadcastRow,
    findByIds,
    findForWithdraw,
    findOrderedBroadcastIds,
    updateBroadcastFrequency,
} from './broadcasts.model';
import { shapeBroadcast } from './broadcasts.view';

export const invalidateBroadcasts = () => redis.del(BROADCAST_LIST_REVISION, BROADCAST_SCHEDULE_REVISION);

const loadBroadcasts = async (
    page: number,
    order: ListQuery['order'],
    tab: SearchQuery['tab'],
    terms?: readonly string[],
): Promise<BroadcastListResult> => {
    const [revision, peopleRevision] = await Promise.all([
        getCacheRevision(BROADCAST_LIST_REVISION),
        terms ? getCacheRevision(BROADCAST_PEOPLE_SEARCH_REVISION) : '',
    ]);
    const { items, pagination } = await cacheAsideList({
        idsKey: terms
            ? SEARCH_IDS_KEY(JSON.stringify(terms), tab, order, revision, peopleRevision)
            : IDS_KEY(revision, order),
        itemKey: (id) => BROADCAST_KEY(id, revision),
        page,
        rebuild: async () => ({ ids: await findOrderedBroadcastIds(order, tab, terms), rows: [] }),
        fetchMissing: findByIds,
        shape: shapeBroadcast,
    });
    return { broadcasts: items, pagination };
};

export const listBroadcasts = (page = 1, order: ListQuery['order'] = 'NEWEST') => loadBroadcasts(page, order, 'all');

export const createBroadcast = async (employeeId: string, payload: CreateBody): Promise<ShapedBroadcast> => {
    const { recipients, ...data } = payload;
    const broadcast = await createBroadcastRow(employeeId, recipients, data);
    await invalidateBroadcasts();
    return shapeBroadcast(broadcast);
};

export const withdrawBroadcast = async (id: string): Promise<void> => {
    const exists = await findForWithdraw(id);

    if (!exists) throw err('Broadcast could not be found.', 404);
    if (exists.executed_at) throw err('Broadcast has already been sent.', 409);

    await deleteBroadcastRow(id);
    await invalidateBroadcasts();
};

export const discontinueBroadcast = async (id: string): Promise<ShapedBroadcast> => {
    const exists = await findForWithdraw(id);

    if (!exists) throw err('Broadcast could not be found.', 404);
    if (!exists.frequency) throw err('Broadcast is not repeating.', 409);

    const broadcast = await updateBroadcastFrequency(id);
    await invalidateBroadcasts();
    return shapeBroadcast(broadcast);
};

export const searchBroadcasts = async (
    q: string,
    page = 1,
    tab: SearchQuery['tab'] = 'all',
    order: SearchQuery['order'] = 'NEWEST',
): Promise<BroadcastListResult> => {
    const terms = searchKeywords(q);
    return terms.length ? loadBroadcasts(page, order, tab, terms) : { broadcasts: [], pagination: EMPTY_PAGE };
};
