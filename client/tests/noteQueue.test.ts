import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiEndpoint, apiInterceptor, operationQueue } from 'services/apiClient';
import { getAllRecords } from 'services/indexedDb';

afterEach(() => {
    operationQueue.setEmployeeId(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it.each([200, 422])('delivers the latest note when the preceding request finishes with %i', async (status) => {
    const employee = `note-test-${status}`;
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
        finish = resolve;
    });
    const response = (code: number) => new Response(JSON.stringify({ success: code === 200 }), { status: code });
    const fetch = vi
        .fn()
        .mockReturnValueOnce(pending)
        .mockImplementation(async () => response(200));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    apiInterceptor.resetSession();
    operationQueue.setEmployeeId(employee);

    const save = (content: string, owner = employee) =>
        operationQueue.addOrReplace(
            {
                endpoint: ApiEndpoint.note.save,
                body: { content },
            },
            owner,
        );
    await save('first version');
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await save('newer version');
    await save('last version');
    await save('from an old account', 'previous-employee');
    finish(response(status));
    await vi.waitFor(async () => {
        expect(fetch.mock.calls.map(([, options]) => JSON.parse(options.body).content)).toEqual([
            'first version',
            'last version',
        ]);
        expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]);
    });
});
