import { redisRecord } from 'config/redisRecord.config';
import { jitter, REDIS_TTL } from 'config/cache.config';
import { dropCachedPattern, readCached, settleCached, trackCached } from 'util/cacheBuild.util';
import { TIMELINE_ITEM_KEY, TIMELINE_SEARCH_PATTERN } from './timeline.constants';
import { findTimelineRowIdsByTaskIds, findTimelineRowsByIds } from './timeline.model';
import { shapeRow } from './timeline.view';
import type { Pagination, ShapedRow, TimelineRowsResult } from './timeline.types';

type TimelinePageIds = { blueprints: { blueprint_id: string; row_ids: string[]; pagination: Pagination }[] };

const cacheRow = (row: ShapedRow) => redisRecord.set(TIMELINE_ITEM_KEY(row.id), row, jitter(REDIS_TTL));

const getTimelineRows = async (ids: string[]): Promise<Map<string, ShapedRow>> => {
    const byId = new Map<string, ShapedRow>();
    if (!ids.length) return byId;
    const cached = await redisRecord.mget(...ids.map(TIMELINE_ITEM_KEY));
    cached.forEach((value, index) => {
        if (value) byId.set(ids[index]!, JSON.parse(value) as ShapedRow);
    });
    const missingIds = ids.filter((id) => !byId.has(id));
    if (missingIds.length) {
        const load = (async () => {
            const rows = (await findTimelineRowsByIds(missingIds)).map(shapeRow);
            await Promise.all(rows.map(cacheRow));
            return rows;
        })();
        trackCached(missingIds.map(TIMELINE_ITEM_KEY), load);
        for (const row of await load) byId.set(row.id, row);
    }
    return byId;
};

export const readTimelinePage = async (
    key: string,
    targetPage: number,
    build: () => Promise<TimelineRowsResult>,
): Promise<TimelineRowsResult> => {
    const page = await readCached<TimelinePageIds>(
        key,
        async () => {
            const result = await build();
            await Promise.all(result.blueprints.flatMap(({ rows }) => rows.map(cacheRow)));
            return {
                blueprints: result.blueprints.map(({ blueprint_id, rows, pagination }) => ({
                    blueprint_id,
                    row_ids: rows.map(({ id }) => id),
                    pagination,
                })),
            };
        },
        REDIS_TTL,
        (built) => built.blueprints.every(({ pagination }) => pagination.current_page === targetPage),
    );
    const rows = await getTimelineRows(page.blueprints.flatMap(({ row_ids }) => row_ids));
    return {
        blueprints: page.blueprints.map(({ blueprint_id, row_ids, pagination }) => ({
            blueprint_id,
            rows: row_ids.flatMap((id) => {
                const row = rows.get(id);
                return row ? [row] : [];
            }),
            pagination,
        })),
    };
};

export const refreshTimelineRows = async (projectId: string, rowIds: readonly string[]): Promise<void> => {
    if (!rowIds.length) return;
    await settleCached(rowIds.map(TIMELINE_ITEM_KEY));
    const rows = (await findTimelineRowsByIds([...rowIds])).map(shapeRow);
    await Promise.all([...rows.map(cacheRow), dropCachedPattern(TIMELINE_SEARCH_PATTERN(projectId))]);
};

export const refreshTimelineTaskRows = async (projectId: string, taskIds: readonly string[]): Promise<void> =>
    refreshTimelineRows(projectId, await findTimelineRowIdsByTaskIds([...taskIds]));
