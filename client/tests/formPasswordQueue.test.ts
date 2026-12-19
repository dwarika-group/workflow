import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiEndpoint, apiCall, apiInterceptor, operationQueue } from 'services/apiClient';
import { getAllRecords } from 'services/indexedDb';
import { formPasswordHeaders } from 'features/chainlists/shared/utility/formPassword';

afterEach(() => {
    operationQueue.setEmployeeId(null);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

it('queues a protected form entry with its password and sends the password again on retry', async () => {
    const employee = 'form-password-queue';
    let connected = false;
    const fetch = vi.fn(async (_url: string, _options: { headers: Record<string, string> }) => {
        if (!connected) throw new TypeError('Network request failed');
        return new Response(JSON.stringify({ success: true, data: {} }), { status: 201 });
    });
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('navigator', { onLine: false });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    apiInterceptor.resetSession();
    operationQueue.setEmployeeId(employee);
    const headers = formPasswordHeaders('secret-pass')!;

    const result = await apiCall(ApiEndpoint.chainlist.timelineRowCreate, {
        body: { items: [] },
        params: { projectId: 'project', blueprintId: 'blueprint' },
        headers,
        queueOnOffline: true,
    });
    expect(result).toMatchObject({ success: false, queued: true });
    const firstKey = fetch.mock.calls[0]![1].headers['Idempotency-Key'];
    expect(firstKey).toEqual(expect.any(String));
    await vi.waitFor(async () =>
        expect(await getAllRecords(employee, 'SystemQueue')).toEqual([
            expect.objectContaining({ headers: { ...headers, 'Idempotency-Key': firstKey } }),
        ]),
    );

    connected = true;
    fetch.mockClear();
    operationQueue.resume();
    await vi.waitFor(async () => expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]));
    expect(fetch.mock.calls[0]![1].headers).toMatchObject({ ...headers, 'Idempotency-Key': firstKey });
});
