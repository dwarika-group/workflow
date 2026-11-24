import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from 'services/apiClient';
import {
    ChainlistTimelineService,
    WorkspaceUnavailableError,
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
        await ChainlistTimelineService.listWorkspaceTasks('blueprint-1');
    } catch (error) {
        return error;
    }
    throw new Error('the workspace loaded');
};

beforeEach(() => getMock.mockReset());

describe('loading Workspace tasks for a blueprint that cannot be opened', () => {
    it('reports a blueprint you are no longer assigned to', async () => {
        failWith({ message: 'Not assigned to blueprint.', httpStatus: 403 });
        const error = await loadFailure();
        expect(error).toBeInstanceOf(WorkspaceUnavailableError);
        expect((error as Error).message).toBe('Not assigned to blueprint.');
    });

    it('reports a blueprint that no longer exists', async () => {
        failWith({ message: 'Blueprint could not be found.', httpStatus: 404 });
        expect(await loadFailure()).toBeInstanceOf(WorkspaceUnavailableError);
    });

    it('treats a server error as a normal failure, so the chosen blueprint is kept', async () => {
        failWith({ message: 'Something went wrong.', httpStatus: 500 });
        const error = await loadFailure();
        expect(error).toBeInstanceOf(Error);
        expect(error).not.toBeInstanceOf(WorkspaceUnavailableError);
    });

    it('treats a lost connection as a normal failure, so the chosen blueprint is kept', async () => {
        failWith({ message: 'Please check your connection.' });
        expect(await loadFailure()).not.toBeInstanceOf(WorkspaceUnavailableError);
    });

    it('treats an expired signin as a normal failure, so the chosen blueprint is kept', async () => {
        failWith({ message: 'Your session has expired.' });
        expect(await loadFailure()).not.toBeInstanceOf(WorkspaceUnavailableError);
    });
});
