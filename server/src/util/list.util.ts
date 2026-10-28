import { redis, jitter, singleFlight, REDIS_TTL, PAGE_SIZE } from 'config/cache.config';
import { paginate } from './search.util';

export interface CacheAsideListOptions<Row extends { id: string }, Shaped> {
    idsKey: string;
    itemKey: (id: string) => string;
    page?: number;
    pageSize?: number;
    ttl?: number;
    rebuild: () => Promise<{ ids: string[]; rows: Row[] }>;
    fetchMissing: (ids: string[]) => Promise<Row[]>;
    shape: (row: Row) => Shaped;
}

export interface CacheAsideListResult<Shaped> {
    items: Shaped[];
    pagination: { current_page: number; total_pages: number; has_next: boolean };
}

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
        PAGE_SIZE,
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
    pageSize = PAGE_SIZE,
    ttl = REDIS_TTL,
    rebuild,
    fetchMissing,
    shape,
}: CacheAsideListOptions<Row, Shaped>): Promise<CacheAsideListResult<Shaped>> => {
    let ids: string[];
    const cachedIds = await redis.get(idsKey);
    if (cachedIds) {
        ids = JSON.parse(cachedIds);
    } else {
        ids = await singleFlight(idsKey, async () => {
            const { ids: idsArr, rows } = await rebuild();
            await Promise.all([
                redis.set(idsKey, JSON.stringify(idsArr), 'EX', jitter(ttl)),
                ...rows.map((row) => redis.set(itemKey(row.id), JSON.stringify(shape(row)), 'EX', jitter(ttl))),
            ]);
            return idsArr;
        });
    }

    const { pageIds, safePage, total_pages } = paginate(ids, page, pageSize);

    const mvals = pageIds.length > 0 ? await redis.mget(...pageIds.map(itemKey)) : [];
    const missMap = new Map<string, Shaped>();
    const missingIds = pageIds.filter((_, i) => mvals[i] === null);
    if (missingIds.length > 0) {
        const rows = await fetchMissing(missingIds);
        await Promise.all(
            rows.map((row) => {
                const shaped = shape(row);
                missMap.set(row.id, shaped);
                return redis.set(itemKey(row.id), JSON.stringify(shaped), 'EX', jitter(ttl));
            }),
        );
    }
    const items = pageIds.map((id, i) => {
        const cached = mvals[i];
        return cached !== null && cached !== undefined ? (JSON.parse(cached) as Shaped) : (missMap.get(id) ?? null);
    });

    return {
        items: items.filter((item): item is Shaped => Boolean(item)),
        pagination: { current_page: safePage, total_pages, has_next: safePage < total_pages },
    };
};
