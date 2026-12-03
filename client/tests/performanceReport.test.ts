import { describe, expect, it, vi } from 'vitest';
import { PerformanceService } from 'features/performance/shared/service/PerformanceService';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('services/apiClient', () => ({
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
                employee_id: 'employee',
                grade: 'D+',
                received: { received: 5, completed: 2, delayed: 2, pending: 1, score: -20 },
                delegated: { delegated: 4, completed: 1, delayed: 1, pending: 2, score: -50 },
                attendance: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            grade: 'D+',
            received: { received: 5, completed: 2, delayed: 2, pending: 1, score: -20 },
            delegated: { delegated: 4, completed: 1, delayed: 1, pending: 2, score: -50 },
        });
        expect(mocks.get).toHaveBeenLastCalledWith('/performance/analyze/employee?from=2026-11-09&to=2026-11-15');
    });

    it('preserves zero and the minimum score from the server', async () => {
        mocks.get.mockResolvedValue({
            success: true,
            data: {
                employee_id: 'employee',
                grade: 'A+',
                received: { received: 0, completed: 0, delayed: 0, pending: 0, score: -100 },
                delegated: { delegated: 1, completed: 0, delayed: 1, pending: 0, score: 0 },
                attendance: [],
            },
        });

        expect(await PerformanceService.getReport(payload)).toMatchObject({
            received: { score: -100 },
            delegated: { score: 0 },
        });
    });
});
