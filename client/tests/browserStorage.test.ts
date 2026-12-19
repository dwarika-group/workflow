import 'fake-indexeddb/auto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: { id: 'employee' } }) }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
});

async function loadBuild(commit: string) {
    vi.stubEnv('VITE_LS_KEY', 'workflow');
    vi.stubEnv('VITE_COMMIT_ID', commit);
    vi.resetModules();
    const { LocalKey, ScopedKey, useLocalStorage } = await import('hooks/useLocalStorage');
    const { useScopedStorage } = await import('hooks/useScopedStorage');
    const db = await import('services/indexedDb');

    function withStorage(
        fn: (local: ReturnType<typeof useLocalStorage>, scoped: ReturnType<typeof useScopedStorage>) => void,
    ) {
        function Probe() {
            fn(useLocalStorage(), useScopedStorage());
            return null;
        }
        renderToStaticMarkup(createElement(Probe));
    }

    return { LocalKey, ScopedKey, db, withStorage };
}

it('starts fresh at v5 and keeps the same storage across builds', async () => {
    const stored = new Map([
        ['workflow:auth:account', 'legacy account'],
        ['workflow:ABC1234:employee:tab:performance', 'ANALYZE'],
    ]);
    vi.stubGlobal('localStorage', {
        getItem: (key: string) => stored.get(key) ?? null,
        setItem: (key: string, value: string) => stored.set(key, value),
        removeItem: (key: string) => stored.delete(key),
    });

    const first = await loadBuild('abc1234');
    first.withStorage((local, scoped) => {
        expect(local.get(first.LocalKey.auth.account, '')).toBe('');
        expect(scoped.get(first.ScopedKey.tab.performance, '')).toBe('');
        local.set(first.LocalKey.auth.account, 'saved account');
        scoped.set(first.ScopedKey.tab.performance, 'DISPUTES');
    });
    await first.db.putRecord('employee', 'DataPerformanceAnalyze', { id: 'report' });
    expect(stored.get('workflow:v5:auth:account')).toBe('saved account');
    expect(stored.get('workflow:v5:employee:tab:performance')).toBe('DISPUTES');

    const second = await loadBuild('def5678');
    second.withStorage((local, scoped) => {
        expect(local.get(second.LocalKey.auth.account, '')).toBe('saved account');
        expect(scoped.get(second.ScopedKey.tab.performance, '')).toBe('DISPUTES');
    });
    expect(await second.db.getRecord('employee', 'DataPerformanceAnalyze', 'report')).toMatchObject({ id: 'report' });
    expect(await second.db.getRecord('other-employee', 'DataPerformanceAnalyze', 'report')).toBeUndefined();
    expect((await indexedDB.databases()).map(({ name }) => name).sort()).toEqual([
        'workflow:v5:employee',
        'workflow:v5:other-employee',
    ]);
});
