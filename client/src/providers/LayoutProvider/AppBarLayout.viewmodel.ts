import { useRef, useState, useSyncExternalStore } from 'react';
import { WORKSPACE_TAB, TIMELINE_TAB } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useNavigationContext } from 'routes/NavigationContext';
import { useAuthContext } from 'providers/AuthProvider';
import { useIsBusy } from 'services/apiClient';
import { useMenuContext } from 'providers/MenuProvider';
import { useNoteContext } from 'providers/NoteProvider';
import { useSearchContext } from './LayoutProvider';
import { useBusyIndicator } from './LayoutProvider.viewmodel';
import { subscribeQuery, getStoreQuery } from './queryStore';

export function useAppBarLayoutViewModel(isDesktop: boolean) {
    const isBusy = useIsBusy();
    const { page } = useNavigationContext();
    const scoped = useScopedStorage();
    const { isOpen: mainMenuOpen, toggle: toggleMain, close: closeMain } = useMenuContext();
    const { isOpen: noteMenuOpen, toggle: toggleNote, close: closeNote } = useNoteContext();
    const query = useSyncExternalStore(subscribeQuery, getStoreQuery);
    const {
        hint,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        orderToggle,
        yearDisabled,
        orderDisabled,
        filters,
        history,
        setQuery,
        setQueryAndSearch,
        setFilters,
        submitSearch,
        removeFromHistory,
    } = useSearchContext();
    const activeSort =
        typeof orderToggle === 'boolean' ? orderToggle : query.trim() ? orderToggle.search : orderToggle.list;
    let searchPlaceholder = searchEnabled ? hint : 'Search is unavailable…';
    if (page === 'CHAINLISTS') {
        const savedTab = scoped.get(ScopedKey.tab.chainlist, WORKSPACE_TAB.id);
        if (!savedTab.startsWith(TIMELINE_TAB.id)) {
            searchPlaceholder = WORKSPACE_TAB.hint;
        } else if (searchEnabled && !hint.startsWith('Search timeline')) {
            searchPlaceholder = TIMELINE_TAB.hint;
        }
    }
    const [filterDialogOpen, setFilterDialogOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const { user } = useAuthContext();
    const avatarSrc = user?.avatar_url;
    const inputRef = useRef<HTMLInputElement>(null);
    const showBusy = useBusyIndicator(isBusy);

    const handleToggleMain = () => {
        if (!mainMenuOpen && !isDesktop) closeNote();
        toggleMain();
    };

    const handleToggleNote = () => {
        if (!noteMenuOpen && !isDesktop) closeMain();
        toggleNote();
    };

    const showHistory = historyOpen && searchEnabled && history.length > 0;

    const handleFill = (q: string) => {
        setQuery(q);
        setHistoryOpen(false);
        inputRef.current?.focus();
    };

    const handleFillAndSearch = (q: string) => {
        setQueryAndSearch(q);
        setHistoryOpen(false);
    };

    const fullName = user ? user.name : '';

    return {
        mainMenuOpen,
        noteMenuOpen,
        query,
        searchPlaceholder,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        orderToggle: activeSort !== false,
        showRegistryYear: activeSort !== false && ['EMPLOYEES', 'TIMETABLES', 'ATTENDANCE'].includes(page),
        alphabeticalSort: page === 'EMPLOYEES',
        registryMaxYear: page === 'EMPLOYEES' ? new Date().getFullYear() : 2100,
        yearDisabled,
        orderDisabled: orderDisabled || activeSort === 'disabled',
        filters,
        history,
        setQuery,
        setFilters,
        submitSearch,
        removeFromHistory,
        filterDialogOpen,
        setFilterDialogOpen,
        historyOpen,
        setHistoryOpen,
        user,
        avatarSrc,
        fullName,
        inputRef,
        showBusy,
        handleToggleMain,
        handleToggleNote,
        showHistory,
        handleFill,
        handleFillAndSearch,
    };
}
