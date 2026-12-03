import { describe, expect, it, vi } from 'vitest';
import { PerformanceService } from 'features/performance/shared/service/PerformanceService';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('services/apiClient', () => ({
    api: { get: mocks.get },
    endpointPath: (_endpoint: string, { employeeId }: { employeeId: string }) => `/performance/analyze/${employeeId}`,
    ApiEndpoint: { performance: { analyze: 'analyze' } },
}));

describe('performance card scores', () => {
    const payload = { employeeId: 'employee', range: 'WEEKLY', date: '2026-11-09' } as const;

    it('counts both on-time and late completions toward each card’s score', async () => {
        mocks.get.mockResolvedValue({
            success: true,
            data: {
                employee_id: 'employee',
                received: { received: 5, completed: 2, delayed: 2, pending: 1 },
                delegated: { delegated: 4, completed: 1, delayed: 1, pending: 2 },
                attendance: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            received: { received: 5, completed: 2, delayed: 2, pending: 1, score: -20 },
            delegated: { delegated: 4, completed: 1, delayed: 1, pending: 2, score: -50 },
        });
        expect(mocks.get).toHaveBeenLastCalledWith('/performance/analyze/employee?from=2026-11-09&to=2026-11-15');
    });

    it('shows the floor for empty cards and zero when all delegated tasks are done', async () => {
        mocks.get.mockResolvedValue({
            success: true,
            data: {
                employee_id: 'employee',
                received: { received: 0, completed: 0, delayed: 0, pending: 0 },
                delegated: { delegated: 1, completed: 0, delayed: 1, pending: 0 },
                attendance: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            received: { score: -100 },
            delegated: { score: 0 },
        });
    });
});
