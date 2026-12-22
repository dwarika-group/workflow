import { PassThrough } from 'node:stream';
import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LayoutProvider } from 'providers/LayoutProvider/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';

const state = vi.hoisted(() => ({
    enqueue: vi.fn(),
    scopes: [] as Array<{ label: string; enqueue: unknown }>,
}));

vi.mock('@mui/material', async () => {
    const { createElement } = await import('react');
    return { Box: ({ children }: { children?: ReactNode }) => createElement('div', null, children) };
});
vi.mock('routes/NavigationContext', () => ({ useNavigationContext: () => ({ page: 'GUIDEBOOKS' }) }));
vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: { id: 'self' } }) }));
vi.mock('providers/PinProvider', () => ({
    PinProvider: ({ children }: { children?: ReactNode }) => children,
    usePinContext: () => ({ enabled: false, lock: vi.fn(), change: vi.fn(), remove: vi.fn() }),
}));
vi.mock('providers/PreviewProvider', () => ({
    PreviewProvider: ({ children }: { children?: ReactNode }) => children,
}));
vi.mock('providers/ToastProvider/ToastProvider.viewmodel', () => ({
    useToastViewModel: () => ({ enqueue: state.enqueue, heldModules: [], stack: {} }),
}));
vi.mock('providers/ToastProvider/ToastStack', () => ({ ToastStack: () => null }));
vi.mock('providers/LayoutProvider/AppBarLayout', () => ({ default: () => null }));
vi.mock('providers/LayoutProvider/LayoutProvider.model', async (importOriginal) => ({
    ...(await importOriginal<typeof import('providers/LayoutProvider/LayoutProvider.model')>()),
    APPBAR_HEIGHT: 64,
    APPBAR_HEIGHT_MOBILE: 56,
}));
vi.mock('providers/LayoutProvider/LayoutProvider.viewmodel', () => ({
    useSearchViewModel: () => ({}),
    useResponsiveDrawers: () => {},
    useSessionSync: () => ({ signoutDisabled: false, handleSignout: vi.fn() }),
}));
vi.mock('providers/LayoutProvider/useAccountPreview', async () => {
    const { useToastContext } = await import('providers/ToastProvider');
    return {
        useAccountPreview: () => {
            state.scopes.push({ label: 'Account action', enqueue: useToastContext().enqueue });
            return {
                accountDialog: { instances: [], open: vi.fn(), close: vi.fn(), update: vi.fn() },
                accountLoading: false,
                openAccount: vi.fn(),
            };
        },
    };
});
vi.mock('layouts/MainDrawerLayout', async () => {
    const { createElement } = await import('react');
    const { useToastContext } = await import('providers/ToastProvider');
    return {
        default: function MainDrawerProbe() {
            state.scopes.push({ label: 'Main drawer', enqueue: useToastContext().enqueue });
            return createElement('span', null, 'Main drawer ready');
        },
    };
});
vi.mock('layouts/NoteDrawerLayout', async () => {
    const { createElement } = await import('react');
    const { useToastContext } = await import('providers/ToastProvider');
    return {
        default: function NoteDrawerProbe() {
            state.scopes.push({ label: 'Note drawer', enqueue: useToastContext().enqueue });
            return createElement('span', null, 'Note drawer ready');
        },
    };
});

function PageProbe() {
    state.scopes.push({ label: 'Page', enqueue: useToastContext().enqueue });
    return createElement('span', null, 'Page ready');
}

function renderShell(): Promise<string> {
    return new Promise((resolve, reject) => {
        const output = new PassThrough();
        const chunks: Buffer[] = [];
        output.on('data', (chunk: Buffer) => chunks.push(chunk));
        output.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        output.on('error', reject);
        const stream = renderToPipeableStream(createElement(LayoutProvider, null, createElement(PageProbe)), {
            onAllReady: () => stream.pipe(output),
            onShellError: reject,
            onError: reject,
        });
    });
}

beforeEach(() => {
    state.scopes.length = 0;
});

describe('layout shell toast scope', () => {
    it('renders the lazy note drawer and page with the same live toast context', async () => {
        const html = await renderShell();
        expect(html).toContain('Note drawer ready');
        expect(html).toContain('Page ready');
        for (const label of ['Note drawer', 'Page']) {
            expect(state.scopes).toContainEqual({ label, enqueue: state.enqueue });
        }
    });

    it('provides that toast context to the main drawer and own-profile loading action', async () => {
        const html = await renderShell();
        expect(html).toContain('Main drawer ready');
        for (const label of ['Main drawer', 'Account action']) {
            expect(state.scopes).toContainEqual({ label, enqueue: state.enqueue });
        }
    });
});
