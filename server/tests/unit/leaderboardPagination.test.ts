import { afterEach, describe, expect, it, vi } from 'vitest';

const settings = vi.hoisted(() => ({ pageSize: 100, total: 0 }));

vi.mock('config/cache.config', () => ({
    get PAGE_SIZE() {
        return settings.pageSize;
    },
    REDIS_TTL: 60,
}));
vi.mock('util/cacheBuild.util', () => ({
    readCached: <T>(_key: string, load: () => Promise<T>) => load(),
    dropCached: vi.fn(),
}));
vi.mock('modules/performance/leaderboard/leaderboard.model', () => ({
    findLeaderboard: vi.fn(async (limit: number) =>
        Array.from({ length: Math.min(limit, settings.total) }, (_, index) => ({
            employee_id: `employee-${String(index).padStart(4, '0')}`,
            numerator: 100000 - index,
            denominator: 100,
            rankScore: 100000 - index,
        })),
    ),
}));

const loadService = async (cap: number, pageSize: number, total: number) => {
    vi.resetModules();
    vi.stubEnv('LEADERBOARD_MAX', String(cap));
    settings.pageSize = pageSize;
    settings.total = total;
    return import('modules/performance/leaderboard/leaderboard.service');
};

afterEach(() => {
    vi.unstubAllEnvs();
});

describe('leaderboard pagination', () => {
    it('returns one page up to the cap when LEADERBOARD_MAX is below PAGINATION_MAX', async () => {
        const { listLeaderboard } = await loadService(50, 100, 300);
        const first = await listLeaderboard(1);
        expect(first.entries).toHaveLength(50);
        expect(first.pagination).toEqual({ current_page: 1, total_pages: 1, has_next: false });
        expect(first.entries.map(({ rank }) => rank)).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
    });

    it('pages the capped set by PAGINATION_MAX and stops at LEADERBOARD_MAX', async () => {
        const { listLeaderboard } = await loadService(200, 100, 300);
        const first = await listLeaderboard(1);
        const second = await listLeaderboard(2);
        expect(first.entries).toHaveLength(100);
        expect(first.pagination).toEqual({ current_page: 1, total_pages: 2, has_next: true });
        expect(second.entries).toHaveLength(100);
        expect(second.pagination).toEqual({ current_page: 2, total_pages: 2, has_next: false });
        expect(second.entries[0]!.rank).toBe(101);
        expect(second.entries.at(-1)!.rank).toBe(200);
    });

    it('ends with a shorter last page when the cap is not a multiple of the page size', async () => {
        const { listLeaderboard } = await loadService(250, 100, 300);
        const third = await listLeaderboard(3);
        expect(third.entries).toHaveLength(50);
        expect(third.pagination).toEqual({ current_page: 3, total_pages: 3, has_next: false });
    });

    it('lists fewer rows than the cap when fewer employees exist', async () => {
        const { listLeaderboard } = await loadService(200, 100, 30);
        const first = await listLeaderboard(1);
        expect(first.entries).toHaveLength(30);
        expect(first.pagination).toEqual({ current_page: 1, total_pages: 1, has_next: false });
    });
    it('returns nothing when fewer than 3 employees are ranked', async () => {
        const { listLeaderboard } = await loadService(200, 100, 2);
        const first = await listLeaderboard(1);
        expect(first.entries).toEqual([]);
        expect(first.pagination.has_next).toBe(false);
    });

    it('returns the list once 3 employees are ranked', async () => {
        const { listLeaderboard } = await loadService(200, 100, 3);
        expect((await listLeaderboard(1)).entries).toHaveLength(3);
    });
});
