import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('hooks/useLocalStorage', () => ({
    LocalKey: { auth: { account: 'auth:account', pin: 'auth:pin' } },
    STORAGE_KEY_PREFIX: 'test',
}));

import { joinTabSync, TAB_SYNC_HALT, TabSyncOrder } from 'services/tabSync';
import type { TabSyncReason } from 'services/tabSync';
import {
    isAccountStorageKey,
    isFlushed,
    PIN_STORAGE_KEY,
    readAccount,
    SESSION_STORAGE_KEY,
    writeAccount,
} from 'providers/AuthProvider/authAccount';

const values = new Map<string, string>();
const storage = {
    get: (key: string, fallback: string) => values.get(key) ?? fallback,
    set: (key: string, value: string) => values.set(key, value),
    remove: (key: string) => values.delete(key),
    clear: () => values.clear(),
} as unknown as Parameters<typeof readAccount>[0];

const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key });

describe('tab sync chain', () => {
    const leave: (() => void)[] = [];
    beforeEach(() => {
        vi.stubGlobal('window', new EventTarget());
        vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    });
    afterEach(() => {
        leave.splice(0).forEach((fn) => fn());
        vi.unstubAllGlobals();
    });

    const join = (order: TabSyncOrder, calls: string[], halt = false, watches = (_key: string | null) => true) =>
        leave.push(
            joinTabSync({
                order,
                watches,
                reconcile: (reason: TabSyncReason) => {
                    calls.push(`${order}:${reason}`);
                    return halt ? TAB_SYNC_HALT : undefined;
                },
            }),
        );

    it('runs every participant in order, whatever the join order', () => {
        const calls: string[] = [];
        join(TabSyncOrder.activity, calls);
        join(TabSyncOrder.session, calls);
        join(TabSyncOrder.pin, calls);
        window.dispatchEvent(new Event('focus'));
        expect(calls).toEqual(['0:wake', '1:wake', '2:wake']);
    });

    it('stops the chain when a participant halts', () => {
        const calls: string[] = [];
        join(TabSyncOrder.session, calls, true);
        join(TabSyncOrder.pin, calls);
        window.dispatchEvent(new Event('pageshow'));
        expect(calls).toEqual(['0:wake']);
    });

    it('sends storage changes only to participants watching that key, and reports hiding', () => {
        const calls: string[] = [];
        join(TabSyncOrder.session, calls, false, (key) => key === 'session');
        join(TabSyncOrder.pin, calls, false, (key) => key === 'pin');
        window.dispatchEvent(storageEvent('pin'));
        window.dispatchEvent(new Event('pagehide'));
        expect(calls).toEqual(['1:storage', '0:hide', '1:hide']);
    });

    it('keeps the chain going when a participant throws', () => {
        const calls: string[] = [];
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
        leave.push(
            joinTabSync({
                order: TabSyncOrder.session,
                watches: () => true,
                reconcile: () => {
                    throw new Error('boom');
                },
            }),
        );
        join(TabSyncOrder.pin, calls);
        document.dispatchEvent(new Event('resume'));
        expect(calls).toEqual(['1:wake']);
        error.mockRestore();
    });
});

describe('split account storage', () => {
    beforeEach(() => values.clear());

    it('keeps the login flag out of reach of PIN and activity writes', () => {
        writeAccount(storage, { id: 'a', locked_at: 10, entered_at: 20 });
        const stale = readAccount(storage);
        writeAccount(storage, { id: 'a', phone: null, flushed_at: 99 });
        writeAccount(storage, { active_at: stale.entered_at, locked_at: stale.locked_at });
        expect(isFlushed(storage)).toBe(true);
        expect(JSON.parse(values.get('auth:account')!)).toEqual({ id: 'a', phone: null, flushed_at: 99 });
    });

    it('drops the unlock receipt and activity of the previous account on a switch', () => {
        writeAccount(storage, { id: 'a', locked_at: 10, entered_at: 20, active_at: 30, auto_lock_ttl: 60 });
        writeAccount(storage, { id: 'b', flushed_at: null });
        expect(readAccount(storage)).toMatchObject({ id: 'b', locked_at: null, entered_at: null, active_at: null });
    });

    it('ignores PIN fields written for another account', () => {
        writeAccount(storage, { id: 'a', locked_at: 10, entered_at: 20 });
        values.set('auth:account', JSON.stringify({ id: 'b' }));
        expect(readAccount(storage)).toMatchObject({ id: 'b', locked_at: null, entered_at: null });
    });

    it('recognises both account keys and a full clear', () => {
        expect(isAccountStorageKey(SESSION_STORAGE_KEY)).toBe(true);
        expect(isAccountStorageKey(PIN_STORAGE_KEY)).toBe(true);
        expect(isAccountStorageKey(null)).toBe(true);
        expect(isAccountStorageKey('test:auth:restrict')).toBe(false);
    });
});
