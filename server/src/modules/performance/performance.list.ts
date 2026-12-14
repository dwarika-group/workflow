import { getCacheRevision, jitter, PAGE_SIZE, REDIS_TTL, redis, singleFlight } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';
import { CHECKLIST_PEOPLE_SEARCH_REVISION } from 'modules/checklists/checklists.constants';

export const performanceListRevision = (module: string, employeeId: string) =>
    `performance:${module}:${employeeId}:revision`;

export const invalidatePerformanceList = (module: string, employeeId: string) =>
    redis.del(performanceListRevision(module, employeeId));

export async function loadPerformanceList<T>(
    module: string,
    employeeId: string,
    scope: string,
    order: string,
    page: number,
    terms: readonly string[] | undefined,
    load: () => Promise<T[]>,
) {
    const [revision, peopleRevision] = await Promise.all([
        getCacheRevision(performanceListRevision(module, employeeId)),
        terms?.length ? getCacheRevision(CHECKLIST_PEOPLE_SEARCH_REVISION) : '',
    ]);
    const key = `performance:${module}:${employeeId}:${scope}:${order}:${revision}:${peopleRevision}:${terms ? `search:${SEARCH_CACHE_VERSION}:${encodeSearchCacheTerm(JSON.stringify(terms))}` : 'list'}`;
    const cached = await redisRecord.get(key);
    const all = cached
        ? (JSON.parse(cached) as T[])
        : await singleFlight(key, async () => {
              const rows = await load();
              await redisRecord.set(key, rows, jitter(REDIS_TTL));
              return rows;
          });
    const total_pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    return {
        items: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
        pagination: { current_page: page, total_pages, has_next: page < total_pages },
    };
}
