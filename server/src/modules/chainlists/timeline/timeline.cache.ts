import { REDIS_TTL } from 'config/cache.config';
import { dropCachedPattern, readCached } from 'util/cacheBuild.util';
import { pickCachedItems, readCachedItems, refreshCachedItems, writeCachedItems } from 'util/cacheItems.util';
import { TIMELINE_ITEM_KEY, TIMELINE_SEARCH_PATTERN } from './timeline.constants';
import { findTimelineRowIdsByTaskIds, findTimelineRowsByIds } from './timeline.model';
import { shapeRow } from './timeline.view';
import type { Pagination, ShapedRow, TimelineRowsResult } from './timeline.types';

type TimelinePageIds = { blueprints: { blueprint_id: string; row_ids: string[]; pagination: Pagination }[] };

const asRow = (row: ShapedRow) => row;

export const readTimelinePage = async (
    key: string,
    targetPage: number,
    build: () => Promise<TimelineRowsResult>,
): Promise<TimelineRowsResult> => {
    const page = await readCached<TimelinePageIds>(
        key,
        async () => {
            const result = await build();
            await writeCachedItems(
                TIMELINE_ITEM_KEY,
                result.blueprints.flatMap(({ rows }) => rows),
                asRow,
            );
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
    const rows = await readCachedItems(
        TIMELINE_ITEM_KEY,
        page.blueprints.flatMap(({ row_ids }) => row_ids),
        findTimelineRowsByIds,
        shapeRow,
    );
    return {
        blueprints: page.blueprints.map(({ blueprint_id, row_ids, pagination }) => ({
            blueprint_id,
            rows: pickCachedItems(row_ids, rows),
            pagination,
        })),
    };
};

export const refreshTimelineRows = async (projectId: string, rowIds: readonly string[]): Promise<void> => {
    if (!rowIds.length) return;
    await Promise.all([
        refreshCachedItems(TIMELINE_ITEM_KEY, rowIds, findTimelineRowsByIds, shapeRow),
        dropCachedPattern(TIMELINE_SEARCH_PATTERN(projectId)),
    ]);
};

export const refreshTimelineTaskRows = async (projectId: string, taskIds: readonly string[]): Promise<void> =>
    refreshTimelineRows(projectId, await findTimelineRowIdsByTaskIds([...taskIds]));
