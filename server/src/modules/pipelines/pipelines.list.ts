import { dropCachedPattern, readCached } from 'util/cacheBuild.util';
import { searchKeywords } from 'util/searchMatch';
import { paginateRows } from 'util/list.util';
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

type PipelineSubmodule = 'blueprints' | 'projects' | 'repeating';

const accessScope = (isWrite: boolean, employeeId: string | null) => (isWrite ? 'write' : `read:${employeeId}`);

export const PIPELINE_LIST_KEY = (
    submodule: PipelineSubmodule,
    route: 'list' | 'options',
    isWrite: boolean,
    employeeId: string | null,
): string => `v1:pipelines:${submodule}:${route}:${accessScope(isWrite, employeeId)}`;

export const PIPELINE_SEARCH_KEY = (
    submodule: PipelineSubmodule,
    isWrite: boolean,
    employeeId: string | null,
    terms: readonly string[],
): string =>
    `v1:pipelines:${submodule}:search:${accessScope(isWrite, employeeId)}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

export const loadPipelineList = <T>(
    submodule: PipelineSubmodule,
    route: 'list' | 'options',
    isWrite: boolean,
    employeeId: string | null,
    load: () => Promise<T[]>,
): Promise<T[]> => readCached(PIPELINE_LIST_KEY(submodule, route, isWrite, employeeId), load);

export const invalidatePipelineCaches = async (submodule: PipelineSubmodule): Promise<void> => {
    await dropCachedPattern(`v1:pipelines:${submodule}:*`);
};

export const invalidatePipelineSearchesOf = async (submodule: PipelineSubmodule): Promise<void> => {
    await dropCachedPattern(`v1:pipelines:${submodule}:search:*`);
};

export const invalidatePipelineSearches = (): Promise<void> => dropCachedPattern('v1:pipelines:*:search:*');

export async function searchPipelineRows<T extends Row>({
    submodule,
    isWrite,
    employeeId,
    q,
    order,
    page,
    load,
    findIds,
    byName = false,
}: {
    submodule: PipelineSubmodule;
    byName?: boolean;
    isWrite: boolean;
    employeeId: string | null;
    q: string;
    order: PipelineOrder;
    page: number;
    load: () => Promise<T[]>;
    findIds: (rows: T[], terms: readonly string[]) => Promise<Set<string>>;
}) {
    const terms = searchKeywords(q);
    if (!terms.length) return paginatePipelineRows<T>([], page, order);

    const rows = await readCached(PIPELINE_SEARCH_KEY(submodule, isWrite, employeeId, terms), async () => {
        const rows = await load();
        const matchedIds = await findIds(rows, terms);
        return rows.filter(({ id }) => matchedIds.has(id));
    });
    return paginatePipelineRows(rows, page, order, byName);
}
