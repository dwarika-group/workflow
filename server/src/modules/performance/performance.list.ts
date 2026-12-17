import { dropByPattern, jitter, PAGE_SIZE, REDIS_TTL } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';

type PerformanceListModule = 'discredits' | 'disputes';

const LIST_CACHE_VERSION = 'v1';

const building = new Map<string, Promise<unknown>>();

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const globMatcher = (pattern: string) => new RegExp(`^${pattern.split('*').map(escapeRegExp).join('.*')}$`);

const dropPerformanceLists = async (pattern: string): Promise<void> => {
    await dropByPattern(pattern);
    const matches = globMatcher(pattern);
    const pending = [...building].filter(([key]) => matches.test(key)).map(([, build]) => build.catch(() => {}));
    if (!pending.length) return;
    await Promise.all(pending);
    await dropByPattern(pattern);
};

export const invalidatePerformanceList = (module: PerformanceListModule, employeeId: string) =>
    dropPerformanceLists(`performance:${module}:${LIST_CACHE_VERSION}:${employeeId}:*`);

export const invalidateAllDisputes = () => dropPerformanceLists('performance:disputes:*');

export const invalidatePerformanceSearches = async (): Promise<void> => {
    await Promise.all([
        dropPerformanceLists('performance:discredits:*:search:*'),
        dropPerformanceLists('performance:disputes:*:search:*'),
    ]);
};

const performanceListKey = (
    module: PerformanceListModule,
    employeeId: string,
    scope: string | null,
    order: string,
    terms: readonly string[] | undefined,
) =>
    [
        'performance',
        module,
        LIST_CACHE_VERSION,
        employeeId,
        terms ? 'search' : 'list',
        ...(scope ? [scope] : []),
        order,
        ...(terms ? [SEARCH_CACHE_VERSION, encodeSearchCacheTerm(JSON.stringify(terms))] : []),
    ].join(':');

export async function loadPerformanceList<T>(
    module: PerformanceListModule,
    employeeId: string,
    scope: string | null,
    order: string,
    page: number,
    terms: readonly string[] | undefined,
    load: () => Promise<T[]>,
) {
    const key = performanceListKey(module, employeeId, scope, order, terms);
    const cached = await redisRecord.get(key);
    let all: T[];
    if (cached) all = JSON.parse(cached) as T[];
    else {
        let build = building.get(key) as Promise<T[]> | undefined;
        if (!build) {
            build = (async () => {
                const rows = await load();
                await redisRecord.set(key, rows, jitter(REDIS_TTL));
                return rows;
            })().finally(() => building.delete(key));
            building.set(key, build);
        }
        all = await build;
    }
    const total_pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    return {
        items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
        pagination: { current_page: page, total_pages, has_next: page < total_pages },
    };
}
