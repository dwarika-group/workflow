import { createElement } from 'react';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IconButtonProps, InputBaseProps, ListItemButtonProps } from '@mui/material';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AppBarLayout from 'providers/LayoutProvider/AppBarLayout';
import MainDrawerLayout from 'layouts/MainDrawerLayout';

const state = vi.hoisted(() => ({
    desktop: false,
    searchEnabled: false,
    noteMenuOpen: false,
    toggleNote: vi.fn(),
    iconButtons: [] as Array<{ label?: string; expanded?: boolean | 'true' | 'false'; onClick?: () => void }>,
    listButtons: [] as Array<{ disabled?: boolean; onClick?: () => void }>,
}));

vi.mock('@mui/material/useMediaQuery', () => ({ default: () => state.desktop }));
vi.mock('hooks/useResponsive', () => ({ useIsDesktop: () => true }));
vi.mock('providers/AuthProvider', () => ({
    useMyPermissions: () => [],
    hasModuleAccess: (_permissions: unknown, permission?: string) => permission === undefined,
}));
vi.mock('providers/MenuProvider', () => ({ useMenuContext: () => ({ isOpen: true, close: vi.fn() }) }));
vi.mock('routes/NavigationContext', () => ({
    useNavigationContext: () => ({ page: 'GUIDEBOOK', navigate: vi.fn() }),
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
        List: container,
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
            state.listButtons.push({ disabled: props.disabled, onClick: props.onClick as (() => void) | undefined });
            return createElement('button', { disabled: props.disabled }, props.children);
        },
    };
});
vi.mock('components', async () => {
    const { createElement } = await import('react');
    return {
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
    state.searchEnabled = false;
    state.noteMenuOpen = false;
    state.iconButtons.length = 0;
    state.listButtons.length = 0;
    state.toggleNote.mockClear();
    vi.stubEnv('VITE_APP_NAME', 'Company Title');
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
        'keeps Logout below Guidebook without module access and respects disabled state (%s)',
        (disabled) => {
            const onLogout = vi.fn();
            const html = renderToStaticMarkup(createElement(MainDrawerLayout, { onLogout, logoutDisabled: disabled }));
            expect(html).not.toContain('Checklists');
            expect(html.indexOf('Logout')).toBeGreaterThan(html.indexOf('Guidebook'));
            const logout = state.listButtons.at(-1);
            expect(logout?.disabled).toBe(disabled);
            if (!disabled) {
                logout?.onClick?.();
                expect(onLogout).toHaveBeenCalledOnce();
            }
        },
    );
});
