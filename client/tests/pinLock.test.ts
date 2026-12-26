import { createElement } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PinProvider } from 'providers/PinProvider/PinProvider';
import { AutoLockMode, DEFAULT_AUTO_LOCK, hasPinUnlock, readPinReceipt } from 'providers/PinProvider/pinLock';
import { parseAccount, readAccount, writeAccount } from 'providers/AuthProvider/authAccount';
import type { AuthAccount } from 'providers/AuthProvider/authAccount';
import type { AutoLock, PinUnlockReceipt } from 'providers/PinProvider/pinLock';
import type { PinMetadata } from 'services/PinService';
import { SigninMode } from 'components/Dialog/SigninDialog/SigninDialog.model';
import type { SigninDialogProps } from 'components/Dialog/SigninDialog/SigninDialog.types';
import { TOAST_TTL } from 'config/env';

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
        employees: [] as Array<{
            id: string;
            activity?: { status: string; active_at: number | null; connected: boolean; at: number };
        }>,
        presence: 'online',
        authScreenOpen: false,
        values: new Map<string, string>(),
        handlers: {} as Record<string, (value?: unknown) => void>,
        verify: vi.fn(),
        requestOtp: vi.fn(),
        verifyOtp: vi.fn(),
        reset: vi.fn(),
        remove: vi.fn(),
        interaction: vi.fn(),
        undo: vi.fn(),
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
    useLayoutEffect: fake.useEffect,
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
    LocalKey: { auth: { account: 'auth:account', pin: 'auth:pin' } },
    STORAGE_KEY_PREFIX: 'test',
    useLocalStorage: () => fake.storage,
}));
vi.mock('hooks/useScopedStorage', () => ({ useScopedStorage: () => fake.storage }));
vi.mock('hooks/useSocketEvents', () => ({
    useSocketEvents: (handlers: typeof fake.handlers) => {
        fake.handlers = handlers;
    },
}));
vi.mock('services/socketClient', () => ({
    socket: {
        on: vi.fn(),
        off: vi.fn(),
        connected: true,
        volatile: { emit: fake.interaction },
        timeout: () => ({ emitWithAck: fake.undo }),
    },
}));
vi.mock('services/PinService', () => ({
    PinService: {
        verify: fake.verify,
        requestOtp: fake.requestOtp,
        verifyOtp: fake.verifyOtp,
        reset: fake.reset,
        remove: fake.remove,
    },
}));
vi.mock('services/apiClient', () => ({
    apiInterceptor: { triggerRefresh: vi.fn() },
    failureMessage: (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback),
}));

const timestamp = Date.parse('2026-11-19T01:00:00.000Z');
const metadata: PinMetadata = { locked_at: '2026-11-19T00:00:00.000Z' };
const nextMetadata: PinMetadata = { locked_at: '2026-11-19T00:30:00.000Z' };
const receipt: PinUnlockReceipt = {
    employee_id: 'self',
    locked_at: Date.parse(metadata.locked_at!),
    entered_at: timestamp - 60_000,
};
type View = {
    context: {
        enabled: boolean;
        locked: boolean;
        lock: () => void;
        change: () => void;
        remove: () => void;
        autoLock: AutoLock;
        selectAutoLock: (value: AutoLock) => void;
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

function storeAccount(changes: Partial<AuthAccount>) {
    writeAccount(fake.storage as unknown as Parameters<typeof writeAccount>[0], changes);
}

function storeReceipt(value = receipt) {
    storeAccount({ id: value.employee_id, locked_at: value.locked_at, entered_at: value.entered_at });
}

const savedAccount = () => readAccount(fake.storage as unknown as Parameters<typeof readAccount>[0]);
const hasSavedReceipt = () => readPinReceipt(savedAccount()) !== null;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(timestamp);
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    fake.hooks.length = 0;
    fake.effects.length = 0;
    fake.values.clear();
    fake.user = { id: 'self', ...metadata };
    fake.authScreenOpen = false;
    fake.presence = 'online';
    fake.employees = [
        {
            id: 'self',
            activity: { status: 'ONLINE', active_at: timestamp / 1000, connected: true, at: timestamp / 1000 },
        },
    ];
    fake.enqueue.mockReset().mockImplementation(() => vi.fn());
    fake.updateUser.mockReset();
    fake.onSignout.mockReset();
    fake.verify.mockReset().mockResolvedValue(metadata);
    fake.requestOtp.mockReset().mockResolvedValue({ expires_at: timestamp / 1000 + 300 });
    fake.verifyOtp
        .mockReset()
        .mockResolvedValue({ verification: 'single-use-proof', expires_at: timestamp / 1000 + 300 });
    fake.reset.mockReset().mockResolvedValue({ metadata: nextMetadata, message: 'PIN changed successfully.' });
    fake.remove.mockReset().mockResolvedValue(undefined);
    fake.interaction.mockReset();
    fake.undo.mockReset().mockResolvedValue(true);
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

    it.each([
        '',
        '{}',
        'null',
        '1234',
        '[]',
        '{"id":"self"}',
        '{"entered_at":-1}',
        '{"id":"self","locked_at":"2026-11-19T00:00:00.000Z","entered_at":1}',
    ])('treats missing or malformed local account %j as locked', (raw) =>
        expect(readPinReceipt(parseAccount(raw))).toBeNull(),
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
        expect(hasSavedReceipt()).toBe(false);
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
        expect(savedAccount()).toMatchObject({
            id: 'self',
            locked_at: Date.parse(metadata.locked_at!),
            entered_at: timestamp,
        });
        expect([...fake.values.values()].join()).not.toContain('0123');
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
        expect(hasSavedReceipt()).toBe(false);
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

    const input = () => {
        const event = new Event('pointermove');
        Object.defineProperty(event, 'isTrusted', { value: true });
        window.dispatchEvent(event);
    };

    it('locks on a late resume before sending activity, even if another device is online', () => {
        storeReceipt();
        expect(render().context.locked).toBe(false);
        vi.setSystemTime(timestamp + 31 * 60_000);
        window.dispatchEvent(new Event('pageshow'));
        input();
        expect(fake.interaction).not.toHaveBeenCalled();
        expect(render().workspaceRendered).toBe(false);
        expect(hasSavedReceipt()).toBe(false);
    });

    it('keeps an interacting device unlocked without sending socket updates', () => {
        storeAccount({ auto_lock_mode: AutoLockMode.IDLE, auto_lock_ttl: null });
        storeReceipt();
        render();
        for (let seconds = 0; seconds < 15 * 60; seconds += 30) {
            input();
            vi.advanceTimersByTime(30_000);
        }
        expect(fake.interaction).not.toHaveBeenCalled();
        expect(fake.enqueue).not.toHaveBeenCalled();
        expect(render().context.locked).toBe(false);
    });

    it('uses the default 30-minute deadline and preserves the remaining Undo time on resume', () => {
        storeReceipt();
        expect(render().context.autoLock).toEqual(DEFAULT_AUTO_LOCK);
        const deadline = receipt.entered_at + 30 * 60_000;
        vi.setSystemTime(deadline + TOAST_TTL / 2);
        window.dispatchEvent(new Event('pageshow'));
        expect(fake.enqueue).toHaveBeenCalledOnce();
        expect(fake.enqueue.mock.lastCall?.[0]).toMatchObject({
            message: 'Lock screen will be enabled',
            undo: true,
            commitOnDismiss: true,
            enqueuedAt: deadline,
        });
        fake.enqueue.mock.lastCall?.[0].onCommit();
        expect(render().context.locked).toBe(true);
        expect(fake.undo).not.toHaveBeenCalled();
    });

    it('persists the selected delay and disables automatic locking without disabling manual lock', () => {
        storeReceipt();
        render().context.selectAutoLock({ mode: AutoLockMode.OFFLINE, ttl: 2700 });
        expect(savedAccount()).toMatchObject({ auto_lock_mode: AutoLockMode.OFFLINE, auto_lock_ttl: 2700 });
        render();
        vi.advanceTimersByTime(39 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();
        render().context.selectAutoLock({ mode: AutoLockMode.DISABLED, ttl: null });
        expect(savedAccount()).toMatchObject({ auto_lock_mode: AutoLockMode.DISABLED, auto_lock_ttl: null });
        render();
        vi.advanceTimersByTime(40 * 60_000);
        expect(fake.enqueue).not.toHaveBeenCalled();
        expect(render().context.locked).toBe(false);
        render().context.lock();
        expect(render().context.locked).toBe(true);
    });

    it('dismisses the warning when genuine input resumes during the Undo window', () => {
        storeReceipt();
        render();
        vi.advanceTimersByTime(29 * 60_000);
        const warning = fake.enqueue.mock.lastCall?.[0];
        const dismiss = fake.enqueue.mock.results.at(-1)?.value;
        expect(warning).toBeDefined();
        input();
        expect(dismiss).toHaveBeenCalledOnce();
        warning.onCommit();
        expect(render().context.locked).toBe(false);
        expect(fake.undo).not.toHaveBeenCalled();
    });

    it('records Undo on the socket and starts a new inactivity window', () => {
        storeReceipt();
        render();
        vi.advanceTimersByTime(29 * 60_000);
        const warning = fake.enqueue.mock.lastCall?.[0];
        warning.onUndo();
        expect(fake.undo).toHaveBeenCalledExactlyOnceWith('employees:lock-undo');
        expect(render().context.locked).toBe(false);

        vi.advanceTimersByTime(30 * 60_000);
        expect(fake.enqueue.mock.lastCall?.[0]).not.toBe(warning);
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
        expect(hasSavedReceipt()).toBe(false);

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
        expect(hasSavedReceipt()).toBe(false);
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
        expect(hasSavedReceipt()).toBe(false);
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
        expect(fake.reset).not.toHaveBeenCalled();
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
        expect(hasSavedReceipt()).toBe(false);
    });

    it('invalidates an old receipt when the session refresh discovers a PIN change', () => {
        storeReceipt();
        render();
        fake.user = { id: 'self', ...nextMetadata };
        render();
        const view = render();
        expect(view.context.locked).toBe(true);
        expect(hasSavedReceipt()).toBe(false);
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
        expect(hasSavedReceipt()).toBe(false);
    });

    it('requires matching receipt again after local storage is cleared from another tab', async () => {
        storeReceipt();
        render();
        await settle();
        fake.values.clear();
        const event = new Event('storage');
        Object.defineProperty(event, 'key', { value: 'test:auth:account' });
        window.dispatchEvent(event);
        expect(render().context.locked).toBe(true);
    });

    it('offers setup when locking an account without a configured PIN', async () => {
        fake.reset.mockResolvedValue({ metadata, message: 'PIN set up successfully.' });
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
        expect(fake.reset).not.toHaveBeenCalled();
        view = render();
        expect(view.dialog?.textData.serverMessage).toBe('Re-enter your PIN.');
        expect(await view.dialog!.onVerify!('0007', '0007')).toBe(true);
        view = render();
        expect(fake.reset).toHaveBeenCalledExactlyOnceWith('0007', '0007', 'single-use-proof');
        expect(fake.enqueue).not.toHaveBeenCalled();
        expect(view.context.enabled).toBe(true);
        expect(view.context.locked).toBe(false);
    });

    it.each(['CHANGE', 'FORGOT'] as const)('requires OTP proof before saving a %s PIN', async (action) => {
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
        expect(view.dialog).toMatchObject({ mode: SigninMode.OTP_VERIFY, solidBackdrop: action === 'FORGOT' });
        expect(fake.reset).not.toHaveBeenCalled();
        await view.dialog!.onVerify!('4321');
        view = render();
        expect(fake.verifyOtp).toHaveBeenCalledExactlyOnceWith(action, '4321');
        expect(view.dialog?.mode).toBe(SigninMode.PIN_GENERATE);
        expect(fake.reset).not.toHaveBeenCalled();
        expect(await view.dialog!.onVerify!('0007', '0007')).toBe(true);
        view = render();
        expect(fake.reset).toHaveBeenCalledExactlyOnceWith('0007', '0007', 'single-use-proof');
        if (action === 'CHANGE') {
            expect(fake.enqueue).toHaveBeenCalledExactlyOnceWith({
                message: 'PIN changed successfully.',
                immediate: true,
            });
        } else {
            expect(fake.enqueue).not.toHaveBeenCalled();
        }
        expect(view.context.locked).toBe(false);
        expect(savedAccount().locked_at).toBe(Date.parse(nextMetadata.locked_at!));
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
        expect(fake.enqueue).not.toHaveBeenCalled();
        expect(view.context.enabled).toBe(false);
        expect(view.context.locked).toBe(false);
        expect(hasSavedReceipt()).toBe(false);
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
        expect(fake.reset).not.toHaveBeenCalled();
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
        expect(hasSavedReceipt()).toBe(false);
    });
});
