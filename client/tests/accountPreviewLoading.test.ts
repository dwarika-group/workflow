import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Employee } from 'providers/EmployeeProvider';
import { useAccountPreview } from 'providers/LayoutProvider/useAccountPreview';

const state = vi.hoisted(() => ({
    user: { id: 'self' } as { id: string } | null,
    enqueue: vi.fn(),
    fetch: vi.fn(),
    setters: [] as ReturnType<typeof vi.fn>[],
    cleanups: [] as Array<() => void>,
    wipe: () => {},
    open: vi.fn(),
}));

vi.mock('react', () => ({
    useCallback: <T>(callback: T) => callback,
    useMemo: <T>(factory: () => T) => factory(),
    useRef: <T>(value: T) => ({ current: value }),
    useState: <T>(value: T) => {
        const setter = vi.fn();
        state.setters.push(setter);
        return [value, setter];
    },
    useEffect: (setup: () => (() => void) | undefined) => {
        const cleanup = setup();
        if (cleanup) state.cleanups.push(cleanup);
    },
}));
vi.mock('components/Dialog/useDialog', () => ({
    useDialog: () => ({ instances: [], open: state.open, close: vi.fn(), update: vi.fn() }),
}));
vi.mock('providers/EmployeeProvider', () => ({
    useEmployeeContext: () => ({ subscribeEmployeeUpdated: () => () => {} }),
}));
vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: state.user }) }));
vi.mock('providers/ToastProvider', () => ({ useToastContext: () => ({ enqueue: state.enqueue }) }));
vi.mock('services/EmployeeService', () => ({ EmployeeService: { getEmployee: state.fetch } }));
vi.mock('services/apiClient', () => ({
    failureMessage: (_error: unknown, fallback: string) => fallback,
    queueSignal: {
        onSessionWipe: (callback: () => void) => {
            state.wipe = callback;
            return () => {};
        },
    },
}));

const menuReady = () => new Promise<void>((resolve) => setTimeout(resolve, 500));

const employee = { id: 'self', name: 'Employee' } as Employee;

beforeEach(() => {
    vi.useFakeTimers();
    state.user = { id: 'self' };
    state.setters.length = 0;
    state.cleanups.length = 0;
    state.enqueue.mockReset();
    state.open.mockReset();
    state.fetch.mockReset().mockResolvedValue(employee);
});

afterEach(() => {
    state.cleanups.forEach((cleanup) => cleanup());
    vi.useRealTimers();
});

describe('own-profile Preview loading', () => {
    it('starts fetching immediately but waits at least half a second before opening the ready dialog', async () => {
        const preview = useAccountPreview();
        const pending = preview.openAccount(menuReady());
        const [setLoadingId] = state.setters;
        expect(state.fetch).toHaveBeenCalledExactlyOnceWith('self');
        expect(setLoadingId).toHaveBeenLastCalledWith('self');
        await vi.advanceTimersByTimeAsync(499);
        expect(state.open).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        await pending;
        expect(state.open).toHaveBeenCalledExactlyOnceWith(employee);
        expect(setLoadingId).toHaveBeenLastCalledWith(null);
    });

    it('continues showing menu loading until a slower API response arrives', async () => {
        let respond!: (value: Employee) => void;
        state.fetch.mockReturnValue(new Promise<Employee>((resolve) => (respond = resolve)));
        const preview = useAccountPreview();
        const pending = preview.openAccount(menuReady());
        await vi.advanceTimersByTimeAsync(1500);
        expect(state.open).not.toHaveBeenCalled();
        expect(state.setters[0]).toHaveBeenLastCalledWith('self');
        respond(employee);
        await pending;
        expect(state.open).toHaveBeenCalledExactlyOnceWith(employee);
        expect(state.setters[0]).toHaveBeenLastCalledWith(null);
    });

    it('shares one request when Preview is clicked again while loading', async () => {
        const preview = useAccountPreview();
        const first = preview.openAccount(menuReady());
        expect(preview.openAccount(menuReady())).toBe(first);
        expect(state.fetch).toHaveBeenCalledOnce();
        await vi.advanceTimersByTimeAsync(500);
        await first;
    });

    it('waits through the minimum delay and reports failures without opening a dialog', async () => {
        state.fetch.mockRejectedValue(new Error('offline'));
        const preview = useAccountPreview();
        const pending = preview.openAccount(menuReady());
        await vi.advanceTimersByTimeAsync(499);
        expect(state.enqueue).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        await pending;
        expect(state.enqueue).toHaveBeenCalledWith({ message: 'Failed to load account', immediate: true });
        expect(state.open).not.toHaveBeenCalled();
        expect(state.setters[0]).toHaveBeenLastCalledWith(null);
    });

    it('discards a pending response when its owner changes or the component unmounts', async () => {
        const preview = useAccountPreview();
        const pending = preview.openAccount(menuReady());
        state.cleanups[0]!();
        await vi.advanceTimersByTimeAsync(500);
        await pending;
        expect(state.open).not.toHaveBeenCalled();
        expect(state.enqueue).not.toHaveBeenCalled();
    });

    it('clears account state on session wipe and ignores a response from the cleared session', async () => {
        const preview = useAccountPreview();
        const pending = preview.openAccount(menuReady());
        state.wipe();
        expect(state.setters[0]).toHaveBeenLastCalledWith(null);
        await vi.advanceTimersByTimeAsync(500);
        await pending;
        expect(state.open).not.toHaveBeenCalled();
        expect(state.enqueue).not.toHaveBeenCalled();
    });

    it('does not request a profile without a signed-in employee', async () => {
        state.user = null;
        const preview = useAccountPreview();
        await preview.openAccount(menuReady());
        expect(state.fetch).not.toHaveBeenCalled();
        expect(state.setters.every((setter) => setter.mock.calls.length === 0)).toBe(true);
    });
});
