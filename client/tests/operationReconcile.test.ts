import 'fake-indexeddb/auto';
import { afterEach, expect, it, vi } from 'vitest';
import { ApiEndpoint, operationQueue, type OperationReconciliation } from 'services/apiClient';

const unsubscribers: (() => void)[] = [];

afterEach(() => {
    unsubscribers.splice(0).forEach((unsubscribe) => unsubscribe());
});

it.each([204, 404, 409] as const)('reconciles a queued change answered with %i', (status) => {
    const listener = vi.fn<(event: OperationReconciliation) => void>();
    unsubscribers.push(operationQueue.onReconciliation(listener));
    const op = { endpoint: ApiEndpoint.checklist.remarks, params: { id: 'task' } };
    expect(operationQueue.reconcile(op, { success: false, httpStatus: status })).toBe(true);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ endpoint: op.endpoint, status }));
});

it.each([403, 422, 500])('leaves a queued change answered with %i to the retry path', (status) => {
    const listener = vi.fn();
    unsubscribers.push(operationQueue.onReconciliation(listener));
    const op = { endpoint: ApiEndpoint.checklist.remarks, params: { id: 'task' } };
    expect(operationQueue.reconcile(op, { success: false, httpStatus: status })).toBe(false);
    expect(listener).not.toHaveBeenCalled();
});

it('does not reconcile a 404 for an endpoint without conflict reconciliation', () => {
    const listener = vi.fn();
    unsubscribers.push(operationQueue.onReconciliation(listener));
    expect(
        operationQueue.reconcile({ endpoint: ApiEndpoint.employee.create }, { success: false, httpStatus: 404 }),
    ).toBe(false);
    expect(listener).not.toHaveBeenCalled();
});
