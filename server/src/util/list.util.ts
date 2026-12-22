import { z } from 'zod';
import { readCached } from './cacheBuild.util';
import { pickCachedItems, readCachedItems, writeCachedItems } from './cacheItems.util';
import { paginate } from './search.util';
import { PAGINATION_MAX, REDIS_TTL } from 'config/env.config';

export interface CacheAsideListOptions<Row extends { id: string }, Shaped> {
    idsKey: string;
    itemKey: (id: string) => string;
    page?: number;
    pageSize?: number;
    ttl?: number;
    rebuild: () => Promise<Row[] | { ids: string[]; rows?: Row[] }>;
    fetchMissing: (ids: string[]) => Promise<Row[]>;
    shape: (row: Row) => Shaped;
}

export interface CacheAsideListResult<Shaped> {
    items: Shaped[];
    pagination: { current_page: number; total_pages: number; has_next: boolean };
}

export const optionalListYear = z
    .union([z.literal('Throughout'), z.coerce.number().int().min(1000).max(9998)])
    .optional()
    .transform((year) => (typeof year === 'number' ? year : undefined));

export const parsePage = (raw: unknown): number => Math.max(1, parseInt(String(raw ?? ''), 10) || 1);

export const EMPTY_PAGE = { current_page: 1, total_pages: 1, has_next: false } as const;

export const paginateRows = <Row extends { id: string }, Shaped>(
    rows: Row[],
    page: number,
    shape: (row: Row) => Shaped,
): CacheAsideListResult<Shaped> => {
    const { pageIds, safePage, total_pages } = paginate(
        rows.map((r) => r.id),
        page,
        PAGINATION_MAX,
    );
    const idSet = new Set(pageIds);
    return {
        items: rows.filter((r) => idSet.has(r.id)).map(shape),
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};

export const cacheAsideList = async <Row extends { id: string }, Shaped>({
    idsKey,
    itemKey,
    page = 1,
    pageSize = PAGINATION_MAX,
    ttl = REDIS_TTL,
    rebuild,
    fetchMissing,
    shape,
}: CacheAsideListOptions<Row, Shaped>): Promise<CacheAsideListResult<Shaped>> => {
    const ids = await readCached(
        idsKey,
        async () => {
            const rebuilt = await rebuild();
            const { ids: rebuiltIds, rows = [] } = Array.isArray(rebuilt)
                ? { ids: rebuilt.map(({ id }) => id), rows: rebuilt }
                : rebuilt;
            await writeCachedItems(itemKey, rows, shape, ttl);
            return rebuiltIds;
        },
        ttl,
    );
    const { pageIds, safePage, total_pages } = paginate(ids, page, pageSize);
    const byId = await readCachedItems(itemKey, pageIds, fetchMissing, shape, ttl);
    return {
        items: pickCachedItems(pageIds, byId),
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};

export const cacheAsideItems = async <Row extends { id: string }, Shaped>(
    options: Omit<CacheAsideListOptions<Row, Shaped>, 'page' | 'pageSize'>,
): Promise<Shaped[]> => (await cacheAsideList({ ...options, pageSize: Number.MAX_SAFE_INTEGER })).items;
