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
    noteMenuOpen: false,
    toggleNote: vi.fn(),
    iconButtons: [] as Array<{ label?: string; expanded?: boolean | 'true' | 'false'; onClick?: () => void }>,
    listButtons: [] as Array<{ label?: string; disabled?: boolean; onClick?: () => void }>,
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
    useNavigationContext: () => ({ page: 'GUIDEBOOK', navigate: state.navigate }),
    MODULES: [
        { id: 'CHECKLISTS', label: 'Checklists', permission: 'CHECKLISTS', group: 1, icon: () => null },
        { id: 'GUIDEBOOK', label: 'Guidebook', permission: undefined, group: 4, icon: () => null },
    ],
}));
vi.mock('config/theme', () => ({ APP_SPACING: { xs: 1.5, sm: 1.5 } }));
vi.mock('@mui/icons-material/MenuTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/SearchTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/CloseTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/TuneTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/LogoutTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/AccountCircleTwoTone', () => ({ default: () => null }));
vi.mock('@mui/icons-material/InfoTwoTone', () => ({ default: () => null }));
vi.mock('@mui/material/styles', async () => {
    const { createElement } = await import('react');
    return {
        styled: (component: import('react').ElementType) => () => (props: Record<string, unknown>) =>
            createElement(component, props),
        useTheme: () => ({
            breakpoints: { up: () => '(min-width:900px)' },
            zIndex: { drawer: 1200, snackbar: 1400 },
            palette: { divider: '' },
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
        AppBar: container,
        Avatar: container,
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
        TooltipButton: ({ label, children }: { label: string; children: ReactNode }) =>
            createElement('button', { 'aria-label': label }, children),
    };
});
vi.mock('providers/LayoutProvider/SearchFilterDialog', () => ({
    SearchFilterDialog: ({ isOpen }: { isOpen: boolean }) => (isOpen ? 'Filter dialog' : null),
}));
vi.mock('providers/LayoutProvider/SearchHistoryDropdown', () => ({ SearchHistoryDropdown: () => 'Search history' }));
vi.mock('providers/LayoutProvider/AppBarLayout.viewmodel', () => ({
    useAppBarLayoutViewModel: () => ({
        mainMenuOpen: false,
        noteMenuOpen: state.noteMenuOpen,
        query: 'previous module query',
        hint: 'Search employees…',
        searchEnabled: state.searchEnabled,
        filtersEnabled: true,
        filtersPersistent: true,
        historyOpen: true,
        filterDialogOpen: true,
        showHistory: true,
        showBusy: false,
        user: { id: 'self', name: 'Person Name', designation: 'Role' },
        avatarSrc: undefined,
        fullName: 'Person Name',
        inputRef: { current: null },
        handleToggleMain: vi.fn(),
        handleToggleNote: state.toggleNote,
        setHistoryOpen: vi.fn(),
        setFilterDialogOpen: vi.fn(),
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
    state.noteMenuOpen = false;
    state.iconButtons.length = 0;
    state.listButtons.length = 0;
    state.toggleNote.mockClear();
    vi.stubEnv('VITE_APP_NAME', 'Company Title');
    vi.stubEnv('VITE_COMMIT_ID', 'abc1234');
});

describe('persistent app bar search', () => {
    it.each([false, true])(
        'shows blank disabled search without stale controls or overlays (desktop: %s)',
        (desktop) => {
            state.desktop = desktop;
            const html = renderAppBar();
            const input = searchInput(html);
            expect(input).toContain('disabled=""');
            expect(input).toContain('placeholder="Search…"');
            expect(input).toContain('value=""');
            expect(html).not.toContain('previous module query');
            expect(html).not.toContain('Filter results');
            expect(html).not.toContain('clear search');
            expect(html).not.toContain('Filter dialog');
            expect(html).not.toContain('Search history');
            expect(html.includes('Person Name')).toBe(desktop);
            expect(html.includes('Company Title')).toBe(desktop);
        },
    );

    it('keeps enabled search and its module hint usable', () => {
        state.searchEnabled = true;
        const input = searchInput(renderAppBar());
        expect(input).not.toContain('disabled=""');
        expect(input).toContain('placeholder="Search employees…"');
        expect(input).toContain('value="previous module query"');
    });
});

describe('profile and logout actions', () => {
    it.each([false, true])('uses the mobile profile to toggle notes (open: %s)', (open) => {
        state.noteMenuOpen = open;
        const html = renderAppBar();
        const button = state.iconButtons.find((entry) => entry.label === `${open ? 'Close' : 'Open'} note`);
        expect(button?.expanded).toBe(open);
        expect(html).toContain('data-employee-avatar="self"');
        button?.onClick?.();
        expect(state.toggleNote).toHaveBeenCalledOnce();
        expect(html).not.toContain('aria-label="Account"');
    });

    it('keeps the desktop profile static with its avatar intact', () => {
        state.desktop = true;
        const html = renderAppBar();
        expect(html).toContain('data-employee-avatar="self"');
        expect(state.iconButtons).toHaveLength(0);
    });

    it.each([false, true])(
        'shows the own-profile footer and exactly three account options without module access (pending: %s)',
        (disabled) => {
            const onLogout = vi.fn();
            const onAccount = vi.fn();
            const html = renderToStaticMarkup(
                createElement(MainDrawerLayout, { onLogout, logoutDisabled: disabled, onAccount }),
            );
            expect(html).not.toContain('Checklists');
            const modules = html.match(/<ul aria-label="Modules">([\s\S]*?)<\/ul>/)?.[1];
            expect(modules).toContain('Guidebook');
            expect(modules).not.toContain('Person Name');
            expect(html).toContain('</ul><hr/><button aria-label="Account options">');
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
            expect(menu.items.map((item) => item.label)).toEqual(['Build No: ABC1234', 'Account', 'Logout']);
            expect(menu.items[0]?.disabled).toBe(true);
            expect(menu.items[2]?.disabled).toBe(disabled);
            menu.onClick(menu.items[0]!);
            expect(onLogout).not.toHaveBeenCalled();
            expect(onAccount).not.toHaveBeenCalled();
            menu.onClick(menu.items[1]!);
            expect(onAccount).toHaveBeenCalledOnce();
            expect(state.navigate).not.toHaveBeenCalled();
            menu.onClick({ ...menu.items[2]!, disabled: false });
            expect(onLogout).toHaveBeenCalledTimes(disabled ? 0 : 1);
        },
    );

    it('shows a build dash when no commit is configured', () => {
        vi.stubEnv('VITE_COMMIT_ID', '');
        renderToStaticMarkup(
            createElement(MainDrawerLayout, { onLogout: vi.fn(), logoutDisabled: false, onAccount: vi.fn() }),
        );
        expect(state.accountMenus.at(-1)?.items[0]?.label).toBe('Build No: —');
    });

    it('closes the mobile menu and opens the own-account preview without navigating', () => {
        state.drawerDesktop = false;
        const onAccount = vi.fn();
        renderToStaticMarkup(createElement(MainDrawerLayout, { onLogout: vi.fn(), logoutDisabled: false, onAccount }));
        const menu = state.accountMenus.at(-1)!;
        menu.onClick(menu.items[1]!);
        expect(onAccount).toHaveBeenCalledOnce();
        expect(state.closeMain).toHaveBeenCalledOnce();
        expect(state.navigate).not.toHaveBeenCalled();
    });
});
