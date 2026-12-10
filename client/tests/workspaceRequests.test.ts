import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from 'services/apiClient';
import { ChainlistTimelineService } from 'features/chainlists/shared/service/ChainlistTimelineService';

vi.mock('services/apiClient', async (importOriginal) => {
    const actual = await importOriginal<typeof import('services/apiClient')>();
    return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const getMock = vi.mocked(api.get);
const pagination = { current_page: 2, total_pages: 3, has_next: true };

beforeEach(() => getMock.mockReset());

describe('Workspace requests', () => {
    it('lists all pending work without a blueprint or year, and forwards the next page', async () => {
        getMock.mockResolvedValue({ success: true, data: { tasks: [], pagination } } as never);
        await ChainlistTimelineService.listWorkspaceTasks('OLDEST');
        await ChainlistTimelineService.listMoreWorkspaceTasks(2, 'OLDEST');
        expect(getMock.mock.calls.map(([url]) => url)).toEqual([
            '/chainlists/workspace/list?order=OLDEST',
            '/chainlists/workspace/list?order=OLDEST&page=2',
        ]);
    });

    it('sends quoted phrases unchanged and forwards search pagination', async () => {
        getMock.mockResolvedValue({ success: true, data: { tasks: [], pagination } } as never);
        await ChainlistTimelineService.searchMoreWorkspaceTasks('"night shift" 2026', 2, 'NEWEST');
        const url = new URL(getMock.mock.calls[0]![0], 'https://example.test');
        expect(url.pathname).toBe('/chainlists/workspace/search');
        expect(Object.fromEntries(url.searchParams)).toEqual({ q: '"night shift" 2026', order: 'NEWEST', page: '2' });
    });
});
