import { describe, expect, it, vi } from 'vitest';
import { PerformanceService } from 'features/performance/shared/service/PerformanceService';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('services/apiClient', async (importOriginal) => ({
    toQueryString: (await importOriginal<typeof import('services/apiClient')>()).toQueryString,
    api: { get: mocks.get },
    endpointPath: (_endpoint: string, { employeeId }: { employeeId: string }) => `/performance/analyze/${employeeId}`,
    ApiEndpoint: { performance: { analyze: 'analyze' } },
}));

describe('server performance grades and scores', () => {
    const payload = { employeeId: 'employee', range: 'WEEKLY', date: '2026-11-09' } as const;

    it('uses the server grade and scores in the report', async () => {
        mocks.get.mockResolvedValue({
            success: true,
            data: {
                employeeId: 'employee',
                range: { from: '2026-11-09', to: '2026-11-15', days: 7 },
                grade: 'D+',
                received: { total: 5, completed: 2, delayed: 2, pending: 1, score: -20 },
                delegated: { total: 4, completed: 1, delayed: 1, pending: 2, score: -50 },
                devices: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            grade: 'D+',
            received: { total: 5, completed: 2, delayed: 2, pending: 1, score: -20 },
            delegated: { total: 4, completed: 1, delayed: 1, pending: 2, score: -50 },
        });
        expect(mocks.get).toHaveBeenLastCalledWith('/performance/analyze/employee?from=2026-11-09&to=2026-11-15');
    });

    it('preserves zero and the minimum score from the server', async () => {
        mocks.get.mockResolvedValue({
            success: true,
            data: {
                employeeId: 'employee',
                range: { from: '2026-11-09', to: '2026-11-15', days: 7 },
                grade: 'A+',
                received: { total: 0, completed: 0, delayed: 0, pending: 0, score: -100 },
                delegated: { total: 1, completed: 0, delayed: 1, pending: 0, score: 0 },
                devices: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            received: { score: -100 },
            delegated: { score: 0 },
        });
    });
});
