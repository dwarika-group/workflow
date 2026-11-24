import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from 'services/apiClient';
import {
    ChainlistTimelineService,
    TimelineUnavailableError,
} from 'features/chainlists/shared/service/ChainlistTimelineService';

vi.mock('services/apiClient', async (importOriginal) => {
    const actual = await importOriginal<typeof import('services/apiClient')>();
    return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const getMock = vi.mocked(api.get);

const failWith = (response: { message?: string; httpStatus?: number }) =>
    getMock.mockResolvedValueOnce({ success: false, ...response } as never);

const loadFailure = async () => {
    try {
        await ChainlistTimelineService.listRows('project-1');
    } catch (error) {
        return error;
    }
    throw new Error('the timeline loaded');
};

beforeEach(() => getMock.mockReset());

describe('loading a timeline that cannot be opened', () => {
    it('reports a project that no longer exists', async () => {
        failWith({ message: 'Project could not be found.', httpStatus: 404 });
        const error = await loadFailure();
        expect(error).toBeInstanceOf(TimelineUnavailableError);
        expect((error as Error).message).toBe('Project could not be found.');
    });

    it('reports a project you can no longer open', async () => {
        failWith({ message: 'Access denied for this action.', httpStatus: 403 });
        expect(await loadFailure()).toBeInstanceOf(TimelineUnavailableError);
    });

    it('treats a server error as a normal failure, so the saved tab is kept', async () => {
        failWith({ message: 'Something went wrong.', httpStatus: 500 });
        const error = await loadFailure();
        expect(error).toBeInstanceOf(Error);
        expect(error).not.toBeInstanceOf(TimelineUnavailableError);
    });

    it('treats a lost connection as a normal failure, so the saved tab is kept', async () => {
        failWith({ message: 'Please check your connection.' });
        expect(await loadFailure()).not.toBeInstanceOf(TimelineUnavailableError);
    });

    it('treats an expired signin as a normal failure, so the saved tab is kept', async () => {
        failWith({ message: 'Your session has expired.' });
        expect(await loadFailure()).not.toBeInstanceOf(TimelineUnavailableError);
    });
});
