import { createElement } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PinProvider } from 'providers/PinProvider/PinProvider';
import { hasPinUnlock, readPinReceipt } from 'providers/PinProvider/pinLock';
import type { OfflineLock, PinUnlockReceipt } from 'providers/PinProvider/pinLock';
import type { PinMetadata } from 'services/PinService';
import { SigninMode } from 'components/Dialog/SigninDialog/SigninDialog.model';
import type { SigninDialogProps } from 'components/Dialog/SigninDialog/SigninDialog.types';

const fake = vi.hoisted(() => {
    interface Slot {
        value?: unknown;
        deps?: readonly unknown[];
        cleanup?: () => void;
    }
    const hooks: Slot[] = [];
    const effects: Array<() => void> = [];
    const version = '2026-11-19T00:00:00.000Z';
    const state = {
        hooks,
        effects,
        cursor: 0,
        user: { id: 'self', locked_at: version } as {
            id: string;
            locked_at?: string;
        },
        employees: [] as Array<{ id: string; activity?: { status: string; expires_at: number | null } }>,
        presence: 'online',
        authScreenOpen: false,
        values: new Map<string, string>(),
        handlers: {} as Record<string, (value?: unknown) => void>,
        verify: vi.fn(),
        setup: vi.fn(),
        requestOtp: vi.fn(),
        verifyOtp: vi.fn(),
        save: vi.fn(),
        remove: vi.fn(),
        ping: vi.fn(),
        updateUser: vi.fn(),
        onSignout: vi.fn(),
        enqueue: vi.fn(),
        storage: {
            get: (key: string, fallback: string) => state.values.get(key) ?? fallback,
            set: (key: string, value: string) => state.values.set(key, value),
            remove: (key: string) => state.values.delete(key),
        },
        useState: <T>(initial: T | (() => T)) => {
            const index = state.cursor++;
            const slot = (hooks[index] ??= {
                value: typeof initial === 'function' ? (initial as () => T)() : initial,
            });
            const setValue = (next: T | ((current: T) => T)) => {
                slot.value = typeof next === 'function' ? (next as (current: T) => T)(slot.value as T) : next;
            };
            return [slot.value as T, setValue] as const;
        },
        useRef: <T>(value: T) => {
            const index = state.cursor++;
            return (hooks[index] ??= { value: { current: value } }).value as { current: T };
        },
        useCallback: <T>(callback: T, deps: readonly unknown[]) => {
            const index = state.cursor++;
            const previous = hooks[index];
            if (!previous || !sameDeps(previous.deps, deps)) hooks[index] = { value: callback, deps };
            return hooks[index]!.value as T;
        },
        useEffect: (setup: () => (() => void) | undefined, deps?: readonly unknown[]) => {
            const index = state.cursor++;
            const previous = hooks[index];
            if (previous && deps && sameDeps(previous.deps, deps)) return;
            const slot = { deps, cleanup: previous?.cleanup };
            hooks[index] = slot;
            effects.push(() => {
                slot.cleanup?.();
                slot.cleanup = setup() || undefined;
            });
        },
    };
    function sameDeps(a: readonly unknown[] | undefined, b: readonly unknown[]) {
        return !!a && a.length === b.length && a.every((value, index) => Object.is(value, b[index]));
    }
    return state;
});

vi.mock('react', async () => ({
    ...(await vi.importActual<typeof import('react')>('react')),
    useState: fake.useState,
    useRef: fake.useRef,
    useCallback: fake.useCallback,
    useEffect: fake.useEffect,
}));
vi.mock('providers/ToastProvider', () => ({ useToastContext: () => ({ enqueue: fake.enqueue }) }));
vi.mock('providers/AuthProvider', () => ({
    useAuthContext: () => ({ user: fake.user, authScreenOpen: fake.authScreenOpen, updateUser: fake.updateUser }),
}));
vi.mock('providers/EmployeeProvider', () => ({
    useEmployeeContext: () => ({
        employees: fake.employees,
        setEmployees: (update: (current: typeof fake.employees) => typeof fake.employees) => {
            fake.employees = update(fake.employees);
            fake.presence =
                fake.employees.find((employee) => employee.id === 'self')?.activity?.status.toLowerCase() || 'offline';
        },
    }),
    useEmployeePresence: () => fake.presence,
}));
vi.mock('hooks/useLocalStorage', () => ({
    LocalKey: { auth: { pinUnlock: 'auth:pinUnlock' } },
    ScopedKey: { auth: { offlineLock: 'auth:offlineLock' } },
    STORAGE_KEY_PREFIX: 'test',
    useLocalStorage: () => fake.storage,
}));
vi.mock('hooks/useScopedStorage', () => ({ useScopedStorage: () => fake.storage }));
vi.mock('hooks/useSocketEvents', () => ({
    useSocketEvents: (handlers: typeof fake.handlers) => {
        fake.handlers = handlers;
    },
}));
vi.mock('services/PinService', () => ({
    PinService: {
        verify: fake.verify,
        setup: fake.setup,
        requestOtp: fake.requestOtp,
        verifyOtp: fake.verifyOtp,
        save: fake.save,
        remove: fake.remove,
        ping: fake.ping,
    },
}));
vi.mock('services/apiClient', () => ({
    failureMessage: (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback),
}));

const timestamp = Date.parse('2026-11-19T01:00:00.000Z');
const metadata: PinMetadata = { locked_at: '2026-11-19T00:00:00.000Z' };
const nextMetadata: PinMetadata = { locked_at: '2026-11-19T00:30:00.000Z' };
const receipt: PinUnlockReceipt = {
    employee_id: 'self',
    locked_at: metadata.locked_at!,
    entered_at: timestamp - 60_000,
};
type View = {
    context: {
        enabled: boolean;
        locked: boolean;
        lock: () => void;
        change: () => void;
        remove: () => void;
        offlineLock: OfflineLock;
        selectOfflineLock: (value: OfflineLock) => void;
    };
    dialog: SigninDialogProps | null;
    workspaceRendered: boolean;
    statusBarMatchesAppBar: boolean;
};

function findProps(node: unknown, match: (props: Record<string, unknown>) => boolean): Record<string, unknown> | null {
    if (Array.isArray(node)) {
        for (const child of node) {
            const found = findProps(child, match);
            if (found) return found;
        }
    }
    if (!node || typeof node !== 'object' || !('props' in node)) return null;
    const props = (node as ReactElement<Record<string, unknown>>).props;
    return match(props) ? props : findProps(props.children, match);
}

function render(): View {
    fake.cursor = 0;
    const root = PinProvider({
        children: createElement('main', { id: 'private-workspace' }),
        onSignout: fake.onSignout,
        signoutDisabled: false,
    });
    const context = root.props.value as View['context'];
    const dialog = findProps(root, (props) => typeof props.onVerify === 'function') as View['dialog'];
    const workspaceRendered = Boolean(findProps(root, (props) => props.id === 'private-workspace'));
    const statusBar = findProps(root, (props) => typeof props.appBarVisible === 'boolean');
    if (!statusBar) throw new Error('Missing mobile status bar');
    fake.effects.splice(0).forEach((effect) => effect());
    return { context, dialog, workspaceRendered, statusBarMatchesAppBar: statusBar.appBarVisible as boolean };
}

async function settle() {
    for (let i = 0; i < 8; i++) await Promise.resolve();
}

function storeReceipt(value = receipt) {
    fake.values.set('auth:pinUnlock', JSON.stringify(value));
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(timestamp);
    vi.stubGlobal('window', new EventTarget());
    fake.hooks.length = 0;
    fake.effects.length = 0;
    fake.values.clear();
    fake.values.set('auth:offlineLock', '0');
    fake.user = { id: 'self', ...metadata };
    fake.authScreenOpen = false;
    fake.presence = 'online';
    fake.employees = [{ id: 'self', activity: { status: 'ONLINE', expires_at: timestamp / 1000 + 300 } }];
    fake.enqueue.mockReset().mockImplementation(() => vi.fn());
    fake.updateUser.mockReset();
    fake.onSignout.mockReset();
    fake.verify.mockReset().mockResolvedValue(metadata);
    fake.setup.mockReset().mockResolvedValue({ metadata, message: 'PIN set up successfully.' });
    fake.requestOtp.mockReset().mockResolvedValue({ expires_at: timestamp / 1000 + 300 });
    fake.verifyOtp
        .mockReset()
        .mockResolvedValue({ verification: 'single-use-proof', expires_at: timestamp / 1000 + 300 });
    fake.save.mockReset().mockResolvedValue({ metadata: nextMetadata, message: 'PIN changed successfully.' });
    fake.remove.mockReset().mockResolvedValue('PIN removed successfully.');
    fake.ping.mockReset().mockResolvedValue({ success: true });
});

afterEach(() => {
    fake.hooks.forEach((hook) => hook.cleanup?.());
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

describe('PIN unlock receipts', () => {
    it('requires matching employee, PIN revision and a real past entry timestamp', () => {
        expect(hasPinUnlock(metadata, 'self', receipt, timestamp)).toBe(true);
        expect(hasPinUnlock(metadata, 'other', receipt, timestamp)).toBe(false);
        expect(hasPinUnlock(nextMetadata, 'self', receipt, timestamp)).toBe(false);
        expect(hasPinUnlock(metadata, 'self', null, timestamp)).toBe(false);
        expect(hasPinUnlock(metadata, 'self', { ...receipt, entered_at: timestamp + 1 }, timestamp)).toBe(false);
        expect(hasPinUnlock({}, 'self', receipt, timestamp)).toBe(false);
    });

    it('reads an unlock receipt saved before locked_at was renamed', () => {
        const { locked_at, ...saved } = receipt;
        expect(readPinReceipt(JSON.stringify({ ...saved, pin_updated_at: locked_at }))).toEqual(receipt);
    });

    it.each(['', '{}', 'null', '1234', '[]', '{"employee_id":"self"}', '{"entered_at":-1}'])(
        'treats missing or malformed local receipt %j as locked',
        (raw) => expect(readPinReceipt(raw)).toBeNull(),
    );
});

describe('PIN screen lock lifecycle', () => {
    it('opens the workspace when the session has no PIN timestamp', () => {
        fake.user = { id: 'self' };
        const view = render();
        expect(view.context.enabled).toBe(false);
        expect(view.context.locked).toBe(false);
        expect(view.workspaceRendered).toBe(true);
    });

    it('clears the PIN on a remote removal and ignores older socket updates', () => {
        storeReceipt();
        render();
        fake.handlers['employees:pin:modify']!({ updated_at: nextMetadata.locked_at });
        expect(render().context.enabled).toBe(false);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
        fake.handlers['employees:pin:modify']!(metadata);
        expect(render().context.enabled).toBe(false);
    });

    it('locks an enabled account with no receipt and hides the workspace until correct verification', async () => {
        let view = render();
        expect(view.context.locked).toBe(true);
        expect(view.workspaceRendered).toBe(false);
        expect(view.dialog).toMatchObject({ mode: SigninMode.PIN_VERIFY, solidBackdrop: true });
        await settle();
        view = render();
        await view.dialog!.onVerify!('0123');
        view = render();
        expect(fake.verify).toHaveBeenCalledExactlyOnceWith('0123');
        expect(view.context.locked).toBe(false);
        expect(view.dialog).toBeNull();
        expect(view.workspaceRendered).toBe(true);
        const saved = JSON.parse(fake.values.get('auth:pinUnlock')!);
        expect(saved).toEqual({ employee_id: 'self', locked_at: metadata.locked_at, entered_at: timestamp });
        expect(Object.keys(saved).sort()).toEqual(['employee_id', 'entered_at', 'locked_at']);
        expect(fake.values.get('auth:pinUnlock')).not.toContain('0123');
    });

    it('removes the unlocked workspace while a global auth screen is open', () => {
        storeReceipt();
        expect(render().workspaceRendered).toBe(true);
        fake.authScreenOpen = true;
        expect(render().workspaceRendered).toBe(false);
        expect(render().dialog).toBeNull();
        fake.authScreenOpen = false;
        expect(render().workspaceRendered).toBe(true);
    });

    it('keeps the lock and receipt empty when the PIN is wrong', async () => {
        fake.verify.mockRejectedValue(new Error('Incorrect PIN.'));
        let view = render();
        await settle();
        view = render();
        await view.dialog!.onVerify!('9999');
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.textData.serverMessage).toBe('Incorrect PIN.');
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });

    it('sends only one PIN verification when the unlock action is submitted twice while busy', async () => {
        let verify!: (value: PinMetadata) => void;
        fake.verify.mockReturnValue(new Promise<PinMetadata>((resolve) => (verify = resolve)));
        let view = render();
        await settle();
        view = render();
        const first = view.dialog!.onVerify!('0123');
        const second = view.dialog!.onVerify!('0123');
        expect(fake.verify).toHaveBeenCalledOnce();
        verify(metadata);
        await Promise.all([first, second]);
        expect(render().context.locked).toBe(false);
    });

    it('does not reuse an unlock receipt from another employee account', () => {
        storeReceipt({ ...receipt, employee_id: 'different-employee' });
        expect(render().context.locked).toBe(true);
    });

    it('latches an offline lock after another device makes the employee online again', async () => {
        storeReceipt();
        let view = render();
        await settle();
        expect(view.context.locked).toBe(false);
        fake.presence = 'idle';
        render();
        fake.presence = 'offline';
        view = render();
        expect(view.context.locked).toBe(false);
        expect(fake.enqueue).toHaveBeenLastCalledWith(
            expect.objectContaining({
                message: 'Lock screen will be enabled',
                undo: true,
                commitOnDismiss: true,
            }),
        );
        fake.enqueue.mock.lastCall?.[0].onCommit();
        expect(fake.ping).not.toHaveBeenCalled();
        expect(render().context.locked).toBe(true);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
        fake.presence = 'online';
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.mode).toBe(SigninMode.PIN_VERIFY);
    });

    it('offers Auto Lock on idle and clears it when activity resumes', () => {
        fake.values.set('auth:offlineLock', 'idle');
        storeReceipt();
        expect(render().context.locked).toBe(false);

        fake.presence = 'idle';
        render();
        expect(fake.enqueue).toHaveBeenCalledOnce();
        const pending = fake.enqueue.mock.lastCall?.[0];

        fake.presence = 'online';
        render();
        pending?.onCommit();
        expect(render().context.locked).toBe(false);
    });

    it('waits ten minutes by default and resets the delay when presence returns online', () => {
        fake.values.delete('auth:offlineLock');
        storeReceipt();
        expect(render().context.offlineLock).toBe('10');
        fake.presence = 'offline';
        render();
        vi.advanceTimersByTime(9 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();
        fake.presence = 'online';
        render();
        vi.advanceTimersByTime(2 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();

        fake.presence = 'offline';
        render();
        vi.advanceTimersByTime(10 * 60_000);
        expect(fake.enqueue).toHaveBeenCalledOnce();
        expect(render().context.locked).toBe(false);
    });

    it('persists the selected delay and disables automatic locking without disabling manual lock', () => {
        storeReceipt();
        render().context.selectOfflineLock('40');
        expect(fake.values.get('auth:offlineLock')).toBe('40');
        fake.presence = 'offline';
        render();
        vi.advanceTimersByTime(39 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();
        render().context.selectOfflineLock('disabled');
        expect(fake.values.get('auth:offlineLock')).toBe('disabled');
        render();
        vi.advanceTimersByTime(2 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();
        expect(render().context.locked).toBe(false);
        render().context.lock();
        expect(render().context.locked).toBe(true);
    });

    it('dismisses a pending lock when presence returns online without locking or sending a ping', () => {
        storeReceipt();
        render();
        fake.presence = 'offline';
        render();
        const pendingToast = fake.enqueue.mock.lastCall?.[0];
        const dismiss = fake.enqueue.mock.results.at(-1)?.value;
        fake.presence = 'online';
        render();
        expect(dismiss).toHaveBeenCalledOnce();

        fake.presence = 'offline';
        render();
        expect(fake.enqueue.mock.lastCall?.[0]).not.toBe(pendingToast);
        pendingToast.onCommit();
        expect(render().context.locked).toBe(false);
        expect(fake.ping).not.toHaveBeenCalled();
    });

    it('records undo without locking, then shows the toast on the next offline transition', () => {
        storeReceipt();
        render();
        fake.presence = 'offline';
        render();
        const toast = fake.enqueue.mock.lastCall?.[0];
        expect(toast).toMatchObject({ message: 'Lock screen will be enabled', undo: true });
        expect(toast).not.toHaveProperty('undoLabel');
        toast.onUndo();
        expect(fake.ping).toHaveBeenCalledTimes(1);
        expect(render().context.locked).toBe(false);

        fake.presence = 'online';
        render();
        fake.presence = 'idle';
        render();
        fake.presence = 'offline';
        render();
        expect(fake.enqueue.mock.lastCall?.[0]).not.toBe(toast);
        expect(render().context.locked).toBe(false);
    });

    it('clears the receipt and immediately locks on the manual lock action', async () => {
        storeReceipt();
        let view = render();
        expect(view.statusBarMatchesAppBar).toBe(true);
        await settle();
        view.context.lock();
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.statusBarMatchesAppBar).toBe(false);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);

        await view.dialog!.onVerify!('0123');
        expect(render().statusBarMatchesAppBar).toBe(true);
    });

    it('invalidates the current receipt when the PIN changes on another device', async () => {
        storeReceipt();
        render();
        await settle();
        fake.handlers['employees:pin:modify']!(nextMetadata);
        const view = render();
        expect(view.context.locked).toBe(true);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
        expect(fake.updateUser).toHaveBeenLastCalledWith(nextMetadata);
    });

    it('does not reopen an old OTP request after a remote PIN change', async () => {
        let respond!: (value: { expires_at: number }) => void;
        fake.requestOtp.mockReturnValue(new Promise<{ expires_at: number }>((resolve) => (respond = resolve)));
        storeReceipt();
        let view = render();
        await settle();
        view.context.change();
        view = render();
        expect(view.dialog?.pending).toBe(true);
        fake.handlers['employees:pin:modify']!(nextMetadata);
        respond({ expires_at: timestamp / 1000 + 300 });
        await settle();
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.mode).toBe(SigninMode.PIN_VERIFY);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });

    it('does not use delayed OTP proof after the PIN revision has changed', async () => {
        let respond!: (value: { verification: string; expires_at: number }) => void;
        fake.verifyOtp.mockReturnValue(
            new Promise<{ verification: string; expires_at: number }>((resolve) => (respond = resolve)),
        );
        storeReceipt();
        let view = render();
        await settle();
        view.context.remove();
        await settle();
        view = render();
        const pending = view.dialog!.onVerify!('4321');
        fake.handlers['employees:pin:modify']!(nextMetadata);
        respond({ verification: 'outdated-proof', expires_at: timestamp / 1000 + 300 });
        await pending;
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.mode).toBe(SigninMode.PIN_VERIFY);
        expect(fake.remove).not.toHaveBeenCalled();
        expect(fake.save).not.toHaveBeenCalled();
    });

    it('does not apply a delayed removal response over a newer remote PIN revision', async () => {
        let respond!: () => void;
        fake.remove.mockReturnValue(new Promise<void>((resolve) => (respond = resolve)));
        storeReceipt();
        let view = render();
        await settle();
        view.context.remove();
        await settle();
        view = render();
        const pending = view.dialog!.onVerify!('4321');
        await settle();
        expect(fake.remove).toHaveBeenCalledExactlyOnceWith('single-use-proof');
        fake.handlers['employees:pin:modify']!(nextMetadata);
        respond();
        await pending;
        view = render();
        expect(view.context.enabled).toBe(true);
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.textData.serverMessage).toContain('PIN changed on another device');
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });

    it('invalidates an old receipt when the session refresh discovers a PIN change', () => {
        storeReceipt();
        render();
        fake.user = { id: 'self', ...nextMetadata };
        render();
        const view = render();
        expect(view.context.locked).toBe(true);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });

    it('keeps newer socket metadata when an older session response arrives', async () => {
        fake.user = { id: 'self' };
        render();
        fake.handlers['employees:pin:modify']!(nextMetadata);
        fake.user = { id: 'self', ...metadata };
        render();
        const view = render();
        expect(view.context.enabled).toBe(true);
        expect(view.context.locked).toBe(true);
        expect(fake.updateUser).toHaveBeenCalledExactlyOnceWith(nextMetadata);
    });

    it('does not let verification using an older PIN revision unlock after a remote change', async () => {
        let verify!: (value: PinMetadata) => void;
        fake.verify.mockReturnValue(new Promise<PinMetadata>((resolve) => (verify = resolve)));
        let view = render();
        await settle();
        view = render();
        const pending = view.dialog!.onVerify!('0123');
        fake.handlers['employees:pin:modify']!(nextMetadata);
        verify(metadata);
        await pending;
        view = render();
        expect(view.context.locked).toBe(true);
        expect(view.dialog?.textData.serverMessage).toContain('PIN changed on another device');
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });

    it('requires matching receipt again after local storage is cleared from another tab', async () => {
        storeReceipt();
        render();
        await settle();
        fake.values.clear();
        const event = new Event('storage');
        Object.defineProperty(event, 'key', { value: 'test:auth:pinUnlock' });
        window.dispatchEvent(event);
        expect(render().context.locked).toBe(true);
    });

    it('offers setup when locking an account without a configured PIN', async () => {
        fake.user = { id: 'self' };
        let view = render();
        await settle();
        expect(view.context.locked).toBe(false);
        view.context.lock();
        await settle();
        view = render();
        expect(view.dialog?.mode).toBe(SigninMode.OTP_VERIFY);
        expect(view.workspaceRendered).toBe(true);
        expect(view.dialog).toMatchObject({ showBranding: false, solidBackdrop: false });
        expect(fake.requestOtp).toHaveBeenCalledExactlyOnceWith('SETUP');
        await view.dialog!.onVerify!('4321');
        view = render();
        expect(view.dialog?.mode).toBe(SigninMode.PIN_GENERATE);
        expect(view.workspaceRendered).toBe(true);
        expect(view.dialog).toMatchObject({ showBranding: false, solidBackdrop: false });
        expect(await view.dialog!.onVerify!('0007')).toBe(false);
        expect(fake.setup).not.toHaveBeenCalled();
        view = render();
        expect(view.dialog?.textData.serverMessage).toBe('Re-enter your PIN.');
        expect(await view.dialog!.onVerify!('0007', '0007')).toBe(true);
        view = render();
        expect(fake.setup).toHaveBeenCalledExactlyOnceWith('0007', '0007', 'single-use-proof');
        expect(fake.enqueue).toHaveBeenCalledExactlyOnceWith({ message: 'PIN set up successfully.', immediate: true });
        expect(view.context.enabled).toBe(true);
        expect(view.context.locked).toBe(false);
    });

    it.each(['CHANGE', 'RESET'] as const)('requires OTP proof before saving a %s PIN', async (action) => {
        storeReceipt();
        let view = render();
        await settle();
        if (action === 'CHANGE') view.context.change();
        else {
            view.context.lock();
            view = render();
            view.dialog!.onForgot!();
        }
        await settle();
        view = render();
        expect(fake.requestOtp).toHaveBeenCalledExactlyOnceWith(action);
        expect(view.workspaceRendered).toBe(action === 'CHANGE');
        expect(view.dialog).toMatchObject({ mode: SigninMode.OTP_VERIFY, solidBackdrop: action === 'RESET' });
        expect(fake.save).not.toHaveBeenCalled();
        await view.dialog!.onVerify!('4321');
        view = render();
        expect(fake.verifyOtp).toHaveBeenCalledExactlyOnceWith(action, '4321');
        expect(view.dialog?.mode).toBe(SigninMode.PIN_GENERATE);
        expect(fake.save).not.toHaveBeenCalled();
        expect(await view.dialog!.onVerify!('0007', '0007')).toBe(true);
        view = render();
        expect(fake.save).toHaveBeenCalledExactlyOnceWith(action, '0007', '0007', 'single-use-proof');
        expect(fake.setup).not.toHaveBeenCalled();
        if (action === 'CHANGE') {
            expect(fake.enqueue).toHaveBeenCalledExactlyOnceWith({
                message: 'PIN changed successfully.',
                immediate: true,
            });
        } else {
            expect(fake.enqueue).not.toHaveBeenCalled();
        }
        expect(view.context.locked).toBe(false);
        expect(JSON.parse(fake.values.get('auth:pinUnlock')!).locked_at).toBe(nextMetadata.locked_at);
    });

    it('removes the PIN only after the removal OTP has produced its proof', async () => {
        storeReceipt();
        let view = render();
        await settle();
        view.context.remove();
        await settle();
        view = render();
        expect(fake.requestOtp).toHaveBeenCalledExactlyOnceWith('REMOVE');
        expect(view.workspaceRendered).toBe(true);
        expect(view.dialog).toMatchObject({ mode: SigninMode.OTP_VERIFY, solidBackdrop: false });
        expect(fake.remove).not.toHaveBeenCalled();
        await view.dialog!.onVerify!('4321');
        view = render();
        expect(fake.verifyOtp).toHaveBeenCalledExactlyOnceWith('REMOVE', '4321');
        expect(fake.remove).toHaveBeenCalledExactlyOnceWith('single-use-proof');
        expect(fake.enqueue).toHaveBeenCalledExactlyOnceWith({ message: 'PIN removed successfully.', immediate: true });
        expect(view.context.enabled).toBe(false);
        expect(view.context.locked).toBe(false);
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
        fake.handlers['employees:pin:modify']!(metadata);
        expect(render().context.enabled).toBe(false);
        fake.handlers['employees:pin:modify']!({ updated_at: nextMetadata.locked_at });
        expect(render().context.enabled).toBe(false);
    });

    it('does not proceed to PIN setup or removal when OTP verification fails', async () => {
        fake.verifyOtp.mockRejectedValue(new Error('Invalid OTP.'));
        storeReceipt();
        let view = render();
        await settle();
        view.context.remove();
        await settle();
        view = render();
        await view.dialog!.onVerify!('1111');
        view = render();
        expect(view.dialog?.mode).toBe(SigninMode.OTP_VERIFY);
        expect(view.dialog?.textData.serverMessage).toBe('Invalid OTP.');
        expect(fake.remove).not.toHaveBeenCalled();
        expect(fake.save).not.toHaveBeenCalled();
    });

    it('ignores a successful PIN response after its owner has unmounted', async () => {
        let verify!: (value: PinMetadata) => void;
        fake.verify.mockReturnValue(new Promise<PinMetadata>((resolve) => (verify = resolve)));
        let view = render();
        await settle();
        view = render();
        const pending = view.dialog!.onVerify!('0123');
        fake.hooks.forEach((hook) => hook.cleanup?.());
        verify(metadata);
        await pending;
        expect(fake.values.has('auth:pinUnlock')).toBe(false);
    });
});
