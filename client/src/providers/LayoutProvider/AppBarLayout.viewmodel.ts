import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { useIsBusy } from 'services/apiClient';
import { useMenuContext } from 'providers/MenuProvider';
import { useNoteContext } from 'providers/NoteProvider';
import { useSearchContext } from './LayoutProvider';
import { useBusyIndicator } from './LayoutProvider.viewmodel';
import { subscribeQuery, getStoreQuery } from './queryStore';

export function useAppBarLayoutViewModel(isDesktop: boolean) {
    const isBusy = useIsBusy();
    const { isOpen: mainMenuOpen, toggle: toggleMain, close: closeMain } = useMenuContext();
    const { isOpen: noteMenuOpen, toggle: toggleNote, close: closeNote } = useNoteContext();
    const query = useSyncExternalStore(subscribeQuery, getStoreQuery);
    const {
        hint,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        yearDisabled,
        filters,
        history,
        setQuery,
        setQueryAndSearch,
        setFilters,
        submitSearch,
        removeFromHistory,
    } = useSearchContext();
    const [filterDialogOpen, setFilterDialogOpen] = useState(false);
    const [historyOpen, setHistoryOpen] = useState(false);
    const { user } = useAuthContext();
    const avatarSrc = user?.avatar_url;
    const inputRef = useRef<HTMLInputElement>(null);
    const showBusy = useBusyIndicator(isBusy);

    useEffect(() => {
        inputRef.current?.focus();
    }, []);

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
        hint,
        searchEnabled,
        filtersEnabled,
        filtersPersistent,
        yearDisabled,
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
