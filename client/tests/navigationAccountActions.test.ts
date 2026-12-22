import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IconButtonProps, InputBaseProps, ListItemButtonProps } from '@mui/material';
import type { OptionMenuProps } from 'components/OptionMenu/OptionMenu.types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppBarLayout from 'providers/LayoutProvider/AppBarLayout';
import MainDrawerLayout from 'layouts/MainDrawerLayout';

const state = vi.hoisted(() => ({
    desktop: false,
    drawerDesktop: true,
    navigate: vi.fn(),
    closeMain: vi.fn(),
    accountMenus: [] as OptionMenuProps[],
    searchEnabled: false,
    orderDisabled: true,
    mainMenuOpen: false,
    noteMenuOpen: false,
    toggleMain: vi.fn(),
    toggleNote: vi.fn(),
    tooltipButtons: [] as (IconButtonProps & { label: string })[],
    styledSx: [] as unknown[],
    iconButtons: [] as Array<{ label?: string; expanded?: boolean | 'true' | 'false'; onClick?: () => void }>,
    listButtons: [] as Array<{ label?: string; disabled?: boolean; onClick?: () => void }>,
    commitId: 'abc1234',
}));

vi.mock('config/env', async (importOriginal) => ({
    ...(await importOriginal<typeof import('config/env')>()),
    APP_NAME: 'App Title',
    ORG_NAME: 'Company Title',
    get COMMIT_ID() {
        return state.commitId;
    },
}));

vi.mock('@mui/material/useMediaQuery', () => ({ default: () => state.desktop }));
vi.mock('hooks/useResponsive', () => ({ useIsDesktop: () => state.drawerDesktop }));
vi.mock('providers/AuthProvider', () => ({
    useMyPermissions: () => [],
    useAuthContext: () => ({ user: { id: 'self', name: 'Person Name', designation: 'Role' } }),
    hasModuleAccess: (_permissions: unknown, permission?: string) => permission === undefined,
}));
vi.mock('providers/MenuProvider', () => ({ useMenuContext: () => ({ isOpen: true, close: state.closeMain }) }));
vi.mock('routes/NavigationContext', () => ({
    useNavigationContext: () => ({ page: 'GUIDEBOOKS', navigate: state.navigate }),
    MODULES: [
        { id: 'CHECKLISTS', label: 'Checklists', permission: 'CHECKLISTS', group: 1, icon: () => null },
        { id: 'GUIDEBOOKS', label: 'Guidebooks', permission: undefined, group: 4, icon: () => null },
    ],
}));
vi.mock('config/theme', () => ({
    APP_SPACING: { xs: 1.5, sm: 1.5 },
    SPACING_UNIT_PX: 8,
    TOUCH_DEVICE_MEDIA_QUERY: '@media (hover: none)',
}));
vi.mock('@mui/icons-material/MenuTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/SearchTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/CloseTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/TuneTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/LogoutTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/VisibilityTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/InfoTwoTone', () => ({ default: () => null }));
vi.mock('@mui/material/styles', async () => {
    const { createElement } = await import('react');
    return {
        styled: (component: import('react').ElementType) => () => (props: Record<string, unknown>) => {
            if (props.sx) state.styledSx.push(props.sx);
            return createElement(component, props);
        },
        useTheme: () => ({
            breakpoints: { up: () => '(min-width:900px)', down: () => '(max-width:899.95px)' },
            zIndex: { drawer: 1200, snackbar: 1400 },
            palette: { divider: '', mode: 'light', primary: { main: '#3d9478' } },
            transitions: {
                create: () => '',
                easing: { easeOut: '', sharp: '' },
                duration: { enteringScreen: 0, leavingScreen: 0 },
            },
        }),
    };
});
vi.mock('@mui/material', async () => {
    const { createElement } = await import('react');
    const container = ({ children }: { children?: ReactNode }) => createElement('div', null, children);
    return {
        AppBar: ({ children, sx }: { children?: ReactNode; sx: { zIndex: number } }) =>
            createElement('div', { 'data-app-bar-z-index': sx.zIndex }, children),
        Avatar: ({ src }: { src?: string }) => createElement('span', { 'data-avatar-src': src }),
        Box: container,
        InputAdornment: container,
        Toolbar: container,
        Typography: container,
        Drawer: container,
        List: ({ children, 'aria-label': label }: { children?: ReactNode; 'aria-label'?: string }) =>
            createElement('ul', { 'aria-label': label }, children),
        ListItem: container,
        ListItemIcon: container,
        LinearProgress: () => null,
        Divider: () => createElement('hr'),
        ListItemText: ({ primary }: { primary?: string }) => createElement('span', null, primary),
        InputBase: (props: InputBaseProps) =>
            createElement(
                'div',
                null,
                createElement('input', {
                    ...props.inputProps,
                    disabled: props.disabled,
                    placeholder: props.placeholder,
                    value: props.value as string,
                    onChange: props.onChange,
                }),
                props.endAdornment,
            ),
        IconButton: (props: IconButtonProps) => {
            state.iconButtons.push({
                label: props['aria-label'],
                expanded: props['aria-expanded'],
                onClick: props.onClick as (() => void) | undefined,
            });
            return createElement('button', { 'aria-label': props['aria-label'] }, props.children);
        },
        ListItemButton: (props: ListItemButtonProps) => {
            state.listButtons.push({
                label: props['aria-label'],
                disabled: props.disabled,
                onClick: props.onClick as (() => void) | undefined,
            });
            return createElement(
                'button',
                { disabled: props.disabled, 'aria-label': props['aria-label'] },
                props.children,
            );
        },
    };
});
vi.mock('components', async () => {
    const { createElement } = await import('react');
    return {
        OptionMenu: (props: OptionMenuProps) => {
            state.accountMenus.push(props);
            return null;
        },
        EmployeeAvatar: ({ employeeId }: { employeeId: string }) =>
            createElement('span', { 'data-employee-avatar': employeeId }),
        TooltipButton: (props: IconButtonProps & { label: string }) => {
            state.tooltipButtons.push(props);
            return createElement('button', { 'aria-label': props['aria-label'] ?? props.label }, props.children);
        },
    };
});
vi.mock('providers/LayoutProvider/SearchHistoryDropdown', () => ({ SearchHistoryDropdown: () => 'Search history' }));
vi.mock('providers/LayoutProvider/AppBarLayout.viewmodel', () => ({
    useAppBarLayoutViewModel: () => ({
        mainMenuOpen: state.mainMenuOpen,
        noteMenuOpen: state.noteMenuOpen,
        query: 'previous module query',
        searchPlaceholder: state.searchEnabled ? 'Search employees…' : 'Search is unavailable…',
        searchEnabled: state.searchEnabled,
        orderDisabled: state.orderDisabled,
        filters: { order: 'OLDEST' },
        showHistory: true,
        showBusy: false,
        user: { id: 'self', name: 'Person Name', designation: 'Role' },
        avatarSrc: undefined,
        fullName: 'Person Name',
        inputRef: { current: null },
        handleToggleMain: state.toggleMain,
        handleToggleNote: state.toggleNote,
        setHistoryOpen: vi.fn(),
        setQuery: vi.fn(),
    }),
}));

const renderAppBar = () => renderToStaticMarkup(createElement(AppBarLayout));
const searchInput = (html: string) =>
    html.match(/<input\b[^>]*>/g)?.find((input) => input.includes('aria-label="search"'));

beforeEach(() => {
    state.desktop = false;
    state.drawerDesktop = true;
    state.navigate.mockClear();
    state.closeMain.mockClear();
    state.accountMenus.length = 0;
    state.searchEnabled = false;
    state.orderDisabled = true;
    state.mainMenuOpen = false;
    state.noteMenuOpen = false;
    state.toggleMain.mockClear();
    state.iconButtons.length = 0;
    state.listButtons.length = 0;
    state.toggleNote.mockClear();
    state.tooltipButtons.length = 0;
    state.styledSx.length = 0;
    state.commitId = 'abc1234';
});

describe('persistent app bar search', () => {
    it.each([false, true])(
        'shows blank disabled search without stale controls or overlays (desktop: %s)',
        (desktop) => {
            state.desktop = desktop;
            const html = renderAppBar();
            const input = searchInput(html);
            expect(input).toContain('disabled=""');
            expect(input).toContain('placeholder="Search is unavailable…"');
            expect(state.styledSx).toContainEqual({ color: 'action.disabled' });
            expect(input).toContain('value=""');
            expect(html).not.toContain('previous module query');
            expect(html).not.toContain('Filter results');
            expect(html).not.toContain('clear search');
            expect(html).not.toContain('Filter dialog');
            expect(html).not.toContain('Search history');
            expect(html.includes('Person Name')).toBe(desktop);
            expect(html.includes('Company Title')).toBe(desktop);
            expect(html).not.toContain('App Title');
        },
    );

    it('shows the disabled sort arrow without opening a filter dialog', () => {
        const html = renderAppBar();
        expect(searchInput(html)).toContain('disabled=""');
        expect(html).toContain('aria-label="Sort"');
        expect(state.tooltipButtons).toContainEqual(expect.objectContaining({ label: 'Sort', disabled: true }));
        expect(html).not.toContain('Filter results');
        expect(html).not.toContain('Filter dialog');
    });

    it('shows the sort arrow with enabled search', () => {
        state.searchEnabled = true;
        state.orderDisabled = false;
        expect(renderAppBar()).toContain('aria-label="Oldest"');
        expect(state.tooltipButtons).toContainEqual(expect.objectContaining({ label: 'Oldest', disabled: false }));
    });

    it('keeps enabled search and its module hint usable', () => {
        state.searchEnabled = true;
        const input = searchInput(renderAppBar());
        expect(input).not.toContain('disabled=""');
        expect(input).toContain('placeholder="Search employees…"');
        expect(input).toContain('value="previous module query"');
        expect(state.styledSx).toContainEqual({ color: 'inherit' });
    });
});

describe('profile and signout actions', () => {
    it.each([false, true])('uses the same drawer buttons on mobile without avatars (open: %s)', (open) => {
        state.mainMenuOpen = open;
        state.noteMenuOpen = open;
        const html = renderAppBar();
        expect(html).toContain('data-app-bar-z-index="1403"');
        expect(html).not.toContain('data-employee-avatar');
        expect(html).not.toContain('data-avatar-src');
        expect(html).not.toContain('aria-label="Account"');
        for (const [drawer, toggle] of [
            ['menu', state.toggleMain],
            ['note', state.toggleNote],
        ] as const) {
            const label = `${open ? 'Close' : 'Open'} ${drawer}`;
            const button = state.tooltipButtons.find((entry) => entry.label === label);
            expect(button?.['aria-label']).toBe(label);
            expect(button?.['aria-expanded']).toBe(open);
            button?.onClick?.({} as never);
            expect(toggle).toHaveBeenCalledOnce();
        }
    });

    it('keeps the desktop avatars beside the drawer buttons', () => {
        state.desktop = true;
        const html = renderAppBar();
        expect(html).toContain('data-employee-avatar="self"');
        expect(html).toContain('data-avatar-src="/favicon.svg"');
        expect(html).toContain('data-app-bar-z-index="1201"');
        expect(state.tooltipButtons.map(({ label }) => label)).toEqual(['Open menu', 'Sort', 'Open note']);
    });

    it.each([false, true])(
        'shows the own-profile footer and four account options without module access (pending: %s)',
        async (disabled) => {
            const onSignout = vi.fn();
            const onAccount = vi.fn().mockResolvedValue(undefined);
            const html = renderToStaticMarkup(
                createElement(MainDrawerLayout, {
                    onSignout,
                    signoutDisabled: disabled,
                    pinEnabled: true,
                    onAccount,
                    accountLoading: false,
                }),
            );
            expect(html).not.toContain('Checklists');
            const modules = html.match(/<ul aria-label="Modules">([\s\S]*?)<\/ul>/)?.[1];
            expect(modules).toContain('Guidebooks');
            expect(modules).not.toContain('Person Name');
            expect(html).toContain('</ul><hr/><div><button aria-label="Account options">');
            const accountRow = html.match(/<button aria-label="Account options">([\s\S]*?)<\/button>/)?.[1];
            expect(accountRow).toContain('Person Name');
            expect(accountRow).toContain('Role');
            expect(accountRow).toContain('data-employee-avatar="self"');
            expect(html).not.toContain('</button><hr');
            expect(html).toContain('Person Name');
            expect(html).toContain('Role');
            expect(html).toContain('data-employee-avatar="self"');
            expect(state.iconButtons).toHaveLength(0);
            expect(state.listButtons.at(-1)?.label).toBe('Account options');
            const menu = state.accountMenus.at(-1)!;
            expect(menu.items.map((item) => item.label)).toEqual(['ABC1234', 'Preview', 'Locking', 'Signout']);
            expect(menu.items[0]?.disabled).toBe(true);
            expect(menu.items[3]?.disabled).toBe(disabled);
            expect(menu.items[3]?.color).toBe('error');
            menu.onClick(menu.items[0]!, Promise.resolve());
            expect(onSignout).not.toHaveBeenCalled();
            expect(onAccount).not.toHaveBeenCalled();
            menu.onClick(menu.items[1]!, Promise.resolve());
            await onAccount.mock.results[0]!.value;
            expect(onAccount).toHaveBeenCalledOnce();
            expect(state.navigate).not.toHaveBeenCalled();
            menu.onClick({ ...menu.items[3]!, disabled: false }, Promise.resolve());
            expect(onSignout).toHaveBeenCalledTimes(disabled ? 0 : 1);
        },
    );

    it('shows a build dash when no commit is configured', () => {
        state.commitId = '';
        renderToStaticMarkup(
            createElement(MainDrawerLayout, {
                onSignout: vi.fn(),
                signoutDisabled: false,
                onAccount: vi.fn().mockResolvedValue(undefined),
                accountLoading: false,
            }),
        );
        expect(state.accountMenus.at(-1)?.items[0]?.label).toBe('—');
    });

    it('keeps the mobile menu open until the own-account preview is ready, without navigating', async () => {
        state.drawerDesktop = false;
        let ready!: () => void;
        const onAccount = vi.fn(() => new Promise<void>((resolve) => (ready = resolve)));
        renderToStaticMarkup(
            createElement(MainDrawerLayout, {
                onSignout: vi.fn(),
                signoutDisabled: false,
                onAccount,
                accountLoading: false,
            }),
        );
        const menu = state.accountMenus.at(-1)!;
        menu.onClick(menu.items[1]!, Promise.resolve());
        expect(onAccount).toHaveBeenCalledOnce();
        expect(state.closeMain).not.toHaveBeenCalled();
        ready();
        await onAccount.mock.results[0]!.value;
        expect(state.closeMain).toHaveBeenCalledOnce();
        expect(state.navigate).not.toHaveBeenCalled();
    });

    it('shows Preview loading while leaving Signout available', () => {
        const onAccount = vi.fn().mockResolvedValue(undefined);
        const onSignout = vi.fn();
        renderToStaticMarkup(
            createElement(MainDrawerLayout, {
                onSignout,
                signoutDisabled: false,
                pinEnabled: true,
                onAccount,
                accountLoading: true,
            }),
        );
        const menu = state.accountMenus.at(-1)!;
        expect(menu.items[1]).toMatchObject({ label: 'Preview', loading: true });
        menu.onClick(menu.items[1]!, Promise.resolve());
        menu.onClick(
            menu.items.find((item) => item.id === 'signout')!,
            Promise.resolve(),
        );
        expect(onAccount).not.toHaveBeenCalled();
        expect(onSignout).toHaveBeenCalledOnce();
    });

    it('offers OTP-protected PIN changes and removal in the Locking submenu', () => {
        const onPinChange = vi.fn();
        const onPinRemove = vi.fn();
        const onAutoLockChange = vi.fn();
        renderToStaticMarkup(
            createElement(MainDrawerLayout, {
                onSignout: vi.fn(),
                signoutDisabled: false,
                onAccount: vi.fn().mockResolvedValue(undefined),
                accountLoading: false,
                pinEnabled: true,
                onPinChange,
                onPinRemove,
                onAutoLockChange,
            }),
        );
        const menu = state.accountMenus.at(-1)!;
        const locking = menu.items.find((item) => item.id === 'locking')!;
        expect(locking.items?.map((item) => item.label)).toEqual(['Auto Lock', 'Change PIN', 'Remove PIN']);
        expect(locking.items?.[2]?.color).toBe('error');
        const settings = locking.items![0]!.items!;
        expect(settings.map(({ label, radio, keepOpen }) => [label, radio, keepOpen])).toEqual([
            ['Disabled', false, true],
            ['When Idle', false, true],
            ['When Offline', false, true],
            ['Offline + 15m', true, true],
            ['Offline + 45m', false, true],
        ]);
        menu.onClick(settings[2]!, Promise.resolve());
        expect(onAutoLockChange).toHaveBeenLastCalledWith({ mode: 'OFFLINE', ttl: null });
        menu.onClick(settings[4]!, Promise.resolve());
        expect(onAutoLockChange).toHaveBeenLastCalledWith({ mode: 'OFFLINE', ttl: 2700 });
        expect(onAutoLockChange).toHaveBeenCalledTimes(2);
        menu.onClick(locking.items![1]!, Promise.resolve());
        menu.onClick(locking.items![2]!, Promise.resolve());
        expect(onPinChange).toHaveBeenCalledOnce();
        expect(onPinRemove).toHaveBeenCalledOnce();
        expect(state.tooltipButtons.map(({ label }) => label)).toContain('Lock');
        expect(state.navigate).not.toHaveBeenCalled();
    });

    it('offers PIN setup before locking has been enabled', () => {
        const onLock = vi.fn();
        renderToStaticMarkup(
            createElement(MainDrawerLayout, {
                onSignout: vi.fn(),
                signoutDisabled: false,
                onAccount: vi.fn().mockResolvedValue(undefined),
                accountLoading: false,
                onLock,
            }),
        );
        const menu = state.accountMenus.at(-1)!;
        const setup = menu.items.find((item) => item.id === 'locking')!.items![0]!;
        expect(setup.label).toBe('Setup PIN');
        expect(menu.items.some((item) => item.id === 'signout')).toBe(false);
        menu.onClick(setup, Promise.resolve());
        expect(onLock).toHaveBeenCalledOnce();
        expect(state.tooltipButtons.map(({ label }) => label)).toContain('Signout');
    });
});
