import { dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems } from 'util/cacheItems.util';
import { searchKeywords } from 'util/searchMatch';
import { cacheAsideList, paginateRows } from 'util/list.util';
import { sortPipelineNames } from 'util/pipelineSearch';

import {
    PIPELINE_ITEM_KEY,
    PIPELINE_ITEMS_PATTERN,
    PIPELINE_LIST_KEY,
    PIPELINE_OPTIONS_KEY,
    PIPELINE_SEARCH_KEY,
    PIPELINE_SEARCHES_PATTERN,
    PIPELINE_SUBMODULE_PATTERN,
    PIPELINES_SEARCH_PATTERN,
    type PipelineNameOrder,
    type PipelineOrder,
    type PipelineSubmodule,
    type PipelineTimeOrder,
} from './pipelines.constants';
import { PAGINATION_MAX } from 'config/env.config';

export type { PipelineNameOrder, PipelineOrder, PipelineSubmodule, PipelineTimeOrder };

type Row = { id: string; name: string; created_at: string | Date };

export function sortPipelineRows<T extends Row>(rows: readonly T[], order: PipelineTimeOrder): T[] {
    const direction = order === 'OLD' ? 1 : -1;
    return [...rows].sort(
        (a, b) =>
            direction *
            (new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id)),
    );
}

const isNameOrder = (order: PipelineOrder): order is PipelineNameOrder => order === 'ASC' || order === 'DSC';

const sortRows = <T extends Row>(rows: readonly T[], order: PipelineOrder) =>
    isNameOrder(order) ? sortPipelineNames(rows, order) : sortPipelineRows(rows, order);

export const paginatePipelineRows = <T extends Row>(rows: T[], page: number, order: PipelineOrder) =>
    paginateRows(sortRows(rows, order), page, (row) => row);

type PipelineSource<T extends Row> = {
    submodule: PipelineSubmodule;
    load: () => Promise<T[]>;
    loadByIds: (ids: string[]) => Promise<T[]>;
};

export const loadPipelinePage = <T extends Row>(
    source: PipelineSource<T>,
    idsKey: string,
    page: number,
    pageSize: number,
    rebuild: () => Promise<T[]>,
) =>
    cacheAsideList<T, T>({
        idsKey,
        itemKey: (id) => PIPELINE_ITEM_KEY(source.submodule, id),
        page,
        pageSize,
        rebuild,
        fetchMissing: source.loadByIds,
        shape: (row) => row,
    });

export const listPipelineRows = <T extends Row>(
    source: PipelineSource<T>,
    { isWrite, employeeId, page, order }: PipelineListQuery,
) =>
    loadPipelinePage(
        source,
        PIPELINE_LIST_KEY(source.submodule, isWrite, employeeId, order),
        page,
        PAGINATION_MAX,
        async () => sortRows(await source.load(), order),
    );

export const listPipelineOptions = async <T extends Row>(
    source: PipelineSource<T>,
    isWrite: boolean,
    employeeId: string | null,
): Promise<T[]> =>
    (
        await loadPipelinePage(
            source,
            PIPELINE_OPTIONS_KEY(source.submodule, isWrite, employeeId),
            1,
            Number.MAX_SAFE_INTEGER,
            source.load,
        )
    ).items;

export const searchPipelineRows = async <T extends Row>(
    source: PipelineSource<T>,
    { isWrite, employeeId, page, order }: PipelineListQuery,
    q: string,
    findIds: (rows: T[], terms: readonly string[]) => Promise<Set<string>>,
) => {
    const terms = searchKeywords(q);
    if (!terms.length) return paginatePipelineRows<T>([], page, order);
    return loadPipelinePage(
        source,
        PIPELINE_SEARCH_KEY(source.submodule, isWrite, employeeId, order, terms),
        page,
        PAGINATION_MAX,
        async () => {
            const rows = await source.load();
            const matchedIds = await findIds(rows, terms);
            return sortRows(
                rows.filter(({ id }) => matchedIds.has(id)),
                order,
            );
        },
    );
};

export type PipelineListQuery = {
    isWrite: boolean;
    employeeId: string | null;
    page: number;
    order: PipelineOrder;
};

const dropPipelineLists = async (submodule: PipelineSubmodule): Promise<void> => {
    await Promise.all(
        (['list', 'options', 'search'] as const).map((kind) =>
            dropCachedPattern(PIPELINE_SUBMODULE_PATTERN(submodule, kind)),
        ),
    );
};

export const invalidatePipelineItems = (submodule: PipelineSubmodule, ids?: readonly string[]): Promise<void> =>
    ids
        ? dropCachedItems((id) => PIPELINE_ITEM_KEY(submodule, id), ids)
        : dropCachedPattern(PIPELINE_ITEMS_PATTERN(submodule));

export const invalidatePipelineCaches = async (
    submodule: PipelineSubmodule,
    ids?: readonly string[],
): Promise<void> => {
    await Promise.all([dropPipelineLists(submodule), invalidatePipelineItems(submodule, ids)]);
};

export const invalidatePipelineSearchesOf = (submodule: PipelineSubmodule): Promise<void> =>
    dropCachedPattern(PIPELINE_SEARCHES_PATTERN(submodule));

export const invalidatePipelineSearches = (): Promise<void> => dropCachedPattern(PIPELINES_SEARCH_PATTERN);
