import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScopedKey } from 'hooks/useLocalStorage';

const fake = vi.hoisted(() => ({ get: vi.fn(), set: vi.fn() }));
vi.mock('hooks/useScopedStorage', () => ({ useScopedStorage: () => fake }));
import { useDrawerToggle } from 'hooks/useDrawerToggle';

beforeEach(() => {
    vi.clearAllMocks();
    fake.get.mockReturnValue('true');
    vi.stubGlobal('window', { matchMedia: () => ({ matches: true }) });
});
afterEach(() => vi.unstubAllGlobals());

function drawer(key: Parameters<typeof useDrawerToggle>[0]) {
    const capture = vi.fn<(value: ReturnType<typeof useDrawerToggle>) => void>();
    function Probe() {
        capture(useDrawerToggle(key));
        return null;
    }
    renderToStaticMarkup(createElement(Probe));
    return capture.mock.calls[0]![0];
}

describe('bound drawer preferences', () => {
    it.each([ScopedKey.drawer.main.toggle, ScopedKey.drawer.note.toggle])(
        'persists automatic closing and restoration without counting them as manual input: %s',
        (key) => {
            const value = drawer(key);
            expect(value.isOpen).toBe(true);
            value.setAutomatically(false);
            expect(fake.set).toHaveBeenLastCalledWith(key, 'false');
            expect(value.getInteractionVersion()).toBe(0);
            value.setAutomatically(true);
            expect(fake.set).toHaveBeenLastCalledWith(key, 'true');
            expect(value.getInteractionVersion()).toBe(0);
        },
    );

    it.each([ScopedKey.drawer.main.toggle, ScopedKey.drawer.note.toggle])(
        'defaults open without saving a mobile layout override: %s',
        (key) => {
            fake.get.mockImplementation((_key, fallback) => fallback);
            vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) });
            const value = drawer(key);
            expect(value.isOpen).toBe(true);
            value.setForViewport(false);
            value.setForViewport();
            expect(fake.set).not.toHaveBeenCalled();
        },
    );

    it('counts every manual open, close, and toggle, even if the final state is unchanged', () => {
        const value = drawer(ScopedKey.drawer.main.toggle);
        value.open();
        value.close();
        value.toggle();
        expect(value.getInteractionVersion()).toBe(3);
        expect(fake.set).toHaveBeenLastCalledWith(ScopedKey.drawer.main.toggle, 'false');
    });
});
