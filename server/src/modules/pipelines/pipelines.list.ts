import { PAGE_SIZE } from 'config/cache.config';
import { dropCached, dropCachedPattern } from 'util/cacheBuild.util';
import { searchKeywords } from 'util/searchMatch';
import { cacheAsideList, paginateRows } from 'util/list.util';
import { sortPipelineNames } from 'util/pipelineSearch';
import { encodeSearchCacheTerm } from 'util/search.util';

export type PipelineOrder = 'NEWEST' | 'OLDEST';

type Row = { id: string; name: string; created_at: string | Date };

export function sortPipelineRows<T extends Row>(rows: readonly T[], order: PipelineOrder): T[] {
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...rows].sort(
        (a, b) =>
            direction *
            (new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id)),
    );
}

export const paginatePipelineRows = <T extends Row>(rows: T[], page: number, order: PipelineOrder, byName = false) =>
    paginateRows(byName ? sortPipelineNames(rows, order) : sortPipelineRows(rows, order), page, (row) => row);

export type PipelineSubmodule = 'blueprints' | 'projects' | 'repeating';

const accessScope = (isWrite: boolean, employeeId: string | null) => (isWrite ? 'write' : `read:${employeeId}`);

export const PIPELINE_ITEM_KEY = (submodule: PipelineSubmodule, id: string): string =>
    `v1:pipelines:${submodule}:item:${id}`;

export const PIPELINE_LIST_KEY = (
    submodule: PipelineSubmodule,
    isWrite: boolean,
    employeeId: string | null,
    order: PipelineOrder,
): string => `v1:pipelines:${submodule}:list:${accessScope(isWrite, employeeId)}:${order}`;

export const PIPELINE_OPTIONS_KEY = (submodule: PipelineSubmodule, isWrite: boolean, employeeId: string | null) =>
    `v1:pipelines:${submodule}:options:${accessScope(isWrite, employeeId)}`;

export const PIPELINE_SEARCH_KEY = (
    submodule: PipelineSubmodule,
    isWrite: boolean,
    employeeId: string | null,
    order: PipelineOrder,
    terms: readonly string[],
): string =>
    `v1:pipelines:${submodule}:search:${accessScope(isWrite, employeeId)}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

type PipelineSource<T extends Row> = {
    submodule: PipelineSubmodule;
    load: () => Promise<T[]>;
    loadByIds: (ids: string[]) => Promise<T[]>;
};

const sortRows = <T extends Row>(rows: T[], order: PipelineOrder, byName: boolean) =>
    byName ? sortPipelineNames(rows, order) : sortPipelineRows(rows, order);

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
        rebuild: async () => {
            const rows = await rebuild();
            return { ids: rows.map(({ id }) => id), rows };
        },
        fetchMissing: source.loadByIds,
        shape: (row) => row,
    });

export const listPipelineRows = <T extends Row>(
    source: PipelineSource<T>,
    { isWrite, employeeId, page, order, byName = false }: PipelineListQuery,
) =>
    loadPipelinePage(
        source,
        PIPELINE_LIST_KEY(source.submodule, isWrite, employeeId, order),
        page,
        PAGE_SIZE,
        async () => sortRows(await source.load(), order, byName),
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
    { isWrite, employeeId, page, order, byName = false }: PipelineListQuery,
    q: string,
    findIds: (rows: T[], terms: readonly string[]) => Promise<Set<string>>,
) => {
    const terms = searchKeywords(q);
    if (!terms.length) return paginatePipelineRows<T>([], page, order);
    return loadPipelinePage(
        source,
        PIPELINE_SEARCH_KEY(source.submodule, isWrite, employeeId, order, terms),
        page,
        PAGE_SIZE,
        async () => {
            const rows = await source.load();
            const matchedIds = await findIds(rows, terms);
            return sortRows(
                rows.filter(({ id }) => matchedIds.has(id)),
                order,
                byName,
            );
        },
    );
};

export type PipelineListQuery = {
    isWrite: boolean;
    employeeId: string | null;
    page: number;
    order: PipelineOrder;
    byName?: boolean;
};

const dropPipelineLists = async (submodule: PipelineSubmodule): Promise<void> => {
    await Promise.all(
        ['list', 'options', 'search'].map((route) => dropCachedPattern(`v1:pipelines:${submodule}:${route}:*`)),
    );
};

export const invalidatePipelineItems = (submodule: PipelineSubmodule, ids?: readonly string[]): Promise<void> =>
    ids
        ? dropCached(ids.map((id) => PIPELINE_ITEM_KEY(submodule, id)))
        : dropCachedPattern(`v1:pipelines:${submodule}:item:*`);

export const invalidatePipelineCaches = async (
    submodule: PipelineSubmodule,
    ids?: readonly string[],
): Promise<void> => {
    await Promise.all([dropPipelineLists(submodule), invalidatePipelineItems(submodule, ids)]);
};

export const invalidatePipelineSearchesOf = (submodule: PipelineSubmodule): Promise<void> =>
    dropCachedPattern(`v1:pipelines:${submodule}:search:*`);

export const invalidatePipelineSearches = (): Promise<void> => dropCachedPattern('v1:pipelines:*:search:*');
