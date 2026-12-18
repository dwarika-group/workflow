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

it.each(['offline', 'gateway'])('keeps the queue head through repeated %s failures', async (failure) => {
    const employee = `queue-${failure}`;
    let connected = false;
    const fetch = vi.fn(async (_url: string, _options: { body: string }) => {
        if (!connected && failure === 'offline') throw new TypeError('Network request failed');
        return new Response(JSON.stringify({ success: connected }), { status: connected ? 200 : 503 });
    });
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    vi.stubGlobal('navigator', { onLine: false });
    apiInterceptor.resetSession();
    operationQueue.setEmployeeId(employee);
    await operationQueue.add({ endpoint: ApiEndpoint.note.save, body: { content: 'first' } });
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await operationQueue.add({ endpoint: ApiEndpoint.note.save, body: { content: 'second' } });

    for (let attempts = 2; attempts <= 6; attempts++) {
        await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(attempts));
        const records = await getAllRecords<{ fail_count: number }>(employee, 'SystemQueue');
        expect(records.map((record) => record.fail_count)).toEqual([0, 0]);
        if (attempts < 6) operationQueue.resume();
    }

    connected = true;
    fetch.mockClear();
    operationQueue.resume();
    await vi.waitFor(async () => expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]));
    expect(fetch.mock.calls.map(([, options]) => JSON.parse(options.body).content)).toEqual(['first', 'second']);
});

it('replays a queued internal form submission at its project and blueprint path', async () => {
    const employee = 'queued-form';
    const items = [{ label: 'Name', data: 'Example' }];
    const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 201 }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();

    operationQueue.setEmployeeId(employee);
    await operationQueue.add({
        endpoint: ApiEndpoint.chainlist.timelineRowCreate,
        params: { projectId: 'project', blueprintId: 'blueprint' },
        body: { items },
    });
    await vi.waitFor(() =>
        expect(fetch).toHaveBeenCalledWith(
            expect.stringContaining('/chainlists/projects/project/blueprints/blueprint/timeline/form/create'),
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ items }) }),
        ),
    );
    await vi.waitFor(async () => expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]));
});

it.each([
    [ApiEndpoint.chainlist.formFileRemove, { blueprintId: 'blueprint' }, 'blueprints/blueprint'],
    [
        ApiEndpoint.chainlist.taskFileRemove,
        { blueprintId: 'blueprint', stepId: 'step' },
        'blueprints/blueprint/steps/step',
    ],
] as const)('replays a queued %s using the filename path', async (endpoint, record, path) => {
    const employee = `queued-attachment-${path.replaceAll('/', '-')}`;
    const filename = `${'0'.repeat(26)}.webp`;
    const request = vi.fn(async () => new Response(JSON.stringify({ success: true })));
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();
    operationQueue.setEmployeeId(employee);

    await operationQueue.add({
        endpoint,
        params: { ...record, projectId: 'project', type: 'photo', filename },
    });
    await vi.waitFor(async () => expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]));
    expect(request).toHaveBeenCalledWith(
        expect.stringMatching(new RegExp(`/chainlists/projects/project/${path}/types/photo/files/${filename}/remove$`)),
        expect.objectContaining({ method: 'DELETE' }),
    );
});

it('settles a Checklist conflict on the first request and publishes the reconciliation instead of rejecting', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 409 }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();
    const reconcile = vi.fn();
    const unsubscribe = operationQueue.onReconciliation(reconcile);
    try {
        const params = { id: 'task' };
        await expect(operationQueue.runOrQueue(ApiEndpoint.checklist.complete, undefined, params)).resolves.toBe(
            'reconciled',
        );
        expect(reconcile).toHaveBeenCalledExactlyOnceWith({
            endpoint: ApiEndpoint.checklist.complete,
            params,
            status: 409,
        });
        await expect(operationQueue.runOrQueue(ApiEndpoint.employee.deactivate, undefined, params)).rejects.toThrow();
        expect(reconcile).toHaveBeenCalledTimes(1);
    } finally {
        unsubscribe();
    }
});

it('consumes queued Checklist conflicts and 204 responses without retrying either operation', async () => {
    const employee = 'checklist-reconciliation';
    const fetch = vi.fn(async (path: string) =>
        path.endsWith('/withdraw')
            ? new Response(null, { status: 204 })
            : new Response(JSON.stringify({ success: false }), { status: 409 }),
    );
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();
    operationQueue.setEmployeeId(employee);
    await operationQueue.add({ endpoint: ApiEndpoint.checklist.create, optimisticIds: ['temp_item'] });
    await operationQueue.add({ endpoint: ApiEndpoint.checklist.withdraw, params: { id: 'task' } });
    await vi.waitFor(async () => {
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]);
    });
    const reconcile = vi.fn();
    const unsubscribe = operationQueue.onReconciliation(reconcile);
    try {
        expect(reconcile).toHaveBeenCalledWith(
            expect.objectContaining({
                endpoint: ApiEndpoint.checklist.create,
                optimisticIds: ['temp_item'],
                status: 409,
            }),
        );
        expect(reconcile).toHaveBeenCalledWith(
            expect.objectContaining({ endpoint: ApiEndpoint.checklist.withdraw, params: { id: 'task' }, status: 204 }),
        );
    } finally {
        unsubscribe();
    }
});

it('routes a queued Chainlist conflict to its module even when another module is subscribed', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ success: false }), { status: 409 }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();
    const employee = 'chainlist-reconciliation';
    operationQueue.setEmployeeId(employee);
    const checklist = vi.fn();
    const unsubscribeChecklist = operationQueue.onReconciliation(checklist, ({ endpoint }) =>
        endpoint.startsWith('checklist.'),
    );
    try {
        const params = { projectId: 'project', taskId: 'task' };
        await operationQueue.add({ endpoint: ApiEndpoint.chainlist.taskAction, params });
        await vi.waitFor(async () => {
            expect(fetch).toHaveBeenCalledOnce();
            expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]);
        });
        expect(checklist).not.toHaveBeenCalled();
        const chainlist = vi.fn();
        const unsubscribeChainlist = operationQueue.onReconciliation(chainlist, ({ endpoint }) =>
            endpoint.startsWith('chainlist.'),
        );
        try {
            expect(chainlist).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({
                    endpoint: ApiEndpoint.chainlist.taskAction,
                    params,
                    status: 409,
                }),
            );
        } finally {
            unsubscribeChainlist();
        }
    } finally {
        unsubscribeChecklist();
    }
});

it('settles Pipelines conflicts and no-content deletions when replaying offline operations', async () => {
    const employee = 'pipelines-reconciliation';
    const fetch = vi.fn(async (path: string) =>
        path.endsWith('/remove')
            ? new Response(null, { status: 204 })
            : new Response(JSON.stringify({ success: false }), { status: 409 }),
    );
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('document', { cookie: '' });
    apiInterceptor.resetSession();
    const reconcile = vi.fn();
    const unsubscribe = operationQueue.onReconciliation(reconcile, ({ endpoint }) => endpoint.startsWith('pipeline.'));
    try {
        operationQueue.setEmployeeId(employee);
        const params = { blueprintId: 'blueprint' };
        await operationQueue.add({
            endpoint: ApiEndpoint.pipeline.swapSteps,
            body: { step_a_id: 'a', step_b_id: 'b', expected_step_ids: ['a', 'b'] },
            params,
        });
        await operationQueue.add({ endpoint: ApiEndpoint.pipeline.removeBlueprint, params });
        await vi.waitFor(async () => expect(await getAllRecords(employee, 'SystemQueue')).toEqual([]));
        expect(fetch).toHaveBeenCalledTimes(2);
        expect(reconcile.mock.calls.map(([event]) => [event.endpoint, event.status])).toEqual([
            [ApiEndpoint.pipeline.swapSteps, 409],
            [ApiEndpoint.pipeline.removeBlueprint, 204],
        ]);
    } finally {
        unsubscribe();
    }
});
