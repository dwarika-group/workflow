import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsDesktop } from 'hooks/useResponsive';
import { useAuthContext } from 'providers/AuthProvider';
import { apiInterceptor, operationQueue, queueSignal } from 'services/apiClient';
import { socket } from 'services/socketClient';
import { keepSocketAlive } from 'services/socketKeepAlive';
import { useMenuContext } from 'providers/MenuProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { useNoteContext } from 'providers/NoteProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { EmployeeService } from 'services/EmployeeService';
import { useCalendarContext } from 'providers/CalendarProvider';
import { mergeById } from 'utils/pagination';
import type { OptionMenuItem } from 'components';
import type { ModuleId } from 'routes/NavigationContext';
import {
    getSearchHistory,
    pushSearchHistory,
    removeSearchHistoryEntry,
    clearSearchHistory,
    newSearchHistoryId,
    mergeSearchHistoryEntry,
    getSearchFilters,
    setSearchFilters,
} from 'hooks/useSearchHistory';
import type { SearchHistoryEntry, SearchHistoryModule } from 'hooks/useSearchHistory';
import { AVATAR_MENU, NOTE_MENU_ITEM, DEFAULT_FILTERS, MIN_BUSY_MS } from './LayoutProvider.model';
import { setStoreQuery, getStoreQuery } from './queryStore';
import type { AppBarContextValue, ModuleSearchConfig, SearchFilters } from './LayoutProvider.types';

export function useSearchViewModel(page: ModuleId): AppBarContextValue {
    const [hint, setHint] = useState('Search…');
    const [searchEnabled, setSearchEnabledState] = useState(false);
    const [filtersEnabled, setFiltersEnabledState] = useState(false);
    const [filtersPersistent, setFiltersPersistentState] = useState(false);
    const [yearDisabled, setYearDisabledState] = useState(false);

    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;

    const [filters, setFiltersState] = useState<SearchFilters>(DEFAULT_FILTERS);
    useEffect(() => {
        if (!employeeId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setFiltersState(DEFAULT_FILTERS);
            return;
        }
        let cancelled = false;
        getSearchFilters(employeeId, page).then((stored) => {
            if (!cancelled) setFiltersState(stored ?? DEFAULT_FILTERS);
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, page]);
    const setFilters = useCallback(
        (f: SearchFilters) => {
            setFiltersState(f);
            if (employeeId) void setSearchFilters(employeeId, page, f);
        },
        [employeeId, page],
    );

    const [searchTrigger, setSearchTrigger] = useState(0);
    const [historySource, setHistorySource] = useState<SearchHistoryModule | null>(null);
    const historyModule: SearchHistoryModule = historySource ?? page;
    const [history, setHistory] = useState<SearchHistoryEntry[]>([]);

    useEffect(() => {
        if (!employeeId) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setHistory([]);
            return;
        }
        let cancelled = false;
        getSearchHistory(employeeId, historyModule).then((list) => {
            if (!cancelled) setHistory(list);
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, historyModule]);

    const searchEnabledRef = useRef(searchEnabled);
    const configRegistry = useRef<Partial<Record<ModuleId, ModuleSearchConfig>>>({});
    useEffect(() => {
        searchEnabledRef.current = searchEnabled;
    }, [searchEnabled]);

    const applyModuleSearch = useCallback((pageId: ModuleId) => {
        const config = configRegistry.current[pageId] ?? {};
        setSearchEnabledState(config.searchEnabled ?? false);
        setFiltersEnabledState(config.filtersEnabled ?? false);
        setFiltersPersistentState(config.filtersPersistent ?? false);
        setYearDisabledState(config.yearDisabled ?? false);
        if (config.hint) setHint(config.hint);
    }, []);

    useEffect(() => {
        setStoreQuery('');
        // eslint-disable-next-line react-hooks/set-state-in-effect
        applyModuleSearch(page);
    }, [page, applyModuleSearch]);

    useEffect(() => {
        return queueSignal.onSessionWipe(() => {
            setStoreQuery('');
            setFiltersState(DEFAULT_FILTERS);
        });
    }, []);

    const pushHistory = useCallback(
        (q: string) => {
            const term = q.trim().toLowerCase();
            if (!term) return;
            const id = newSearchHistoryId();
            setHistory((prev) => mergeSearchHistoryEntry(prev, id, term));
            if (employeeId) void pushSearchHistory(employeeId, historyModule, id, term);
        },
        [employeeId, historyModule],
    );

    const closeSearch = useCallback(() => setStoreQuery(''), []);
    const setQuery = useCallback((q: string) => setStoreQuery(q), []);
    const setQueryAndSearch = useCallback(
        (q: string) => {
            setStoreQuery(q);
            if (searchEnabledRef.current && q.trim()) pushHistory(q);
            setSearchTrigger((n) => n + 1);
        },
        [pushHistory],
    );
    const registerHint = useCallback((h: string) => setHint(h), []);
    const setSearchEnabled = useCallback((v: boolean) => setSearchEnabledState(v), []);
    const setFiltersEnabled = useCallback((v: boolean) => setFiltersEnabledState(v), []);
    const setFiltersPersistent = useCallback((v: boolean) => setFiltersPersistentState(v), []);
    const setYearDisabled = useCallback((v: boolean) => setYearDisabledState(v), []);
    const registerModuleSearch = useCallback((pageId: ModuleId, config: ModuleSearchConfig) => {
        configRegistry.current[pageId] = config;
    }, []);
    const submitSearch = useCallback(() => {
        const q = getStoreQuery();
        if (searchEnabledRef.current && q.trim()) pushHistory(q);
        setSearchTrigger((n) => n + 1);
    }, [pushHistory]);
    const removeFromHistory = useCallback(
        (id: string) => {
            setHistory((prev) => prev.filter((e) => e.id !== id));
            if (employeeId) void removeSearchHistoryEntry(employeeId, id);
        },
        [employeeId],
    );
    const clearHistory = useCallback(() => {
        setHistory([]);
        if (employeeId) void clearSearchHistory(employeeId, historyModule);
    }, [employeeId, historyModule]);
    const setHistorySourceStable = useCallback(
        (sourceId: SearchHistoryModule | null) => setHistorySource(sourceId),
        [],
    );

    return useMemo(
        () => ({
            hint,
            searchEnabled,
            filtersEnabled,
            filtersPersistent,
            yearDisabled,
            filters,
            searchTrigger,
            history,
            closeSearch,
            setQuery,
            setQueryAndSearch,
            registerHint,
            setSearchEnabled,
            setFiltersEnabled,
            setFiltersPersistent,
            setYearDisabled,
            setFilters,
            registerModuleSearch,
            applyModuleSearch,
            submitSearch,
            removeFromHistory,
            clearHistory,
            setHistorySource: setHistorySourceStable,
        }),
        [
            hint,
            searchEnabled,
            filtersEnabled,
            filtersPersistent,
            yearDisabled,
            filters,
            searchTrigger,
            history,
            closeSearch,
            setQuery,
            setQueryAndSearch,
            registerHint,
            setSearchEnabled,
            setFiltersEnabled,
            setFiltersPersistent,
            setYearDisabled,
            setFilters,
            registerModuleSearch,
            applyModuleSearch,
            submitSearch,
            removeFromHistory,
            clearHistory,
            setHistorySourceStable,
        ],
    );
}

export function useResponsiveDrawers() {
    const isDesktop = useIsDesktop();
    const prevDesktop = useRef(isDesktop);
    const { isOpen: mainOpen, open: openMain, close: closeMain } = useMenuContext();
    const { isOpen: noteOpen, open: openNote, close: closeNote } = useNoteContext();

    useEffect(() => {
        if (!isDesktop && mainOpen && noteOpen) closeNote();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (prevDesktop.current === isDesktop) return;
        if (isDesktop) {
            openMain();
            openNote();
        } else {
            closeMain();
            closeNote();
        }
        prevDesktop.current = isDesktop;
    }, [isDesktop, openMain, openNote, closeMain, closeNote]);
}

export function useSessionSync() {
    const { user, permissions, logout, setPermissions, updateUser } = useAuthContext();
    const { setEmployees, subscribeEmployeeUpdated, subscribeSessionInvalidated } = useEmployeeContext();
    const { setWeeks, setHolidays, setClosures, setLeaves } = useCalendarContext();
    const { navigate } = useNavigationContext();
    const { isOpen: noteOpen, toggle: toggleNote } = useNoteContext();
    const { close: closeMain } = useMenuContext();
    const isDesktop = useIsDesktop();
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const [undoQueuePending, setUndoQueuePending] = useState(() => queueSignal.get());
    const [opQueuePending, setOpQueuePending] = useState(false);
    const [avatarAnchor, setAvatarAnchor] = useState<HTMLElement | null>(null);

    useEffect(() => queueSignal.subscribe(setUndoQueuePending), []);

    useEffect(() => {
        let cancelled = false;
        const refresh = () => {
            operationQueue.hasPending().then((pending) => {
                if (!cancelled) setOpQueuePending(pending);
            });
        };
        refresh();
        const unsubscribe = operationQueue.onChange(refresh);
        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, []);

    useEffect(() => {
        if (!opQueuePending) return;
        const handler = (e: BeforeUnloadEvent) => {
            e.preventDefault();
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, [opQueuePending]);

    useEffect(() => {
        if (!user) return;
        return keepSocketAlive(() => {
            apiInterceptor.triggerRefresh();
            void EmployeeService.getList()
                .then((list) => setEmployees((prev) => mergeById(prev, list)))
                .catch(() => {});
            socket.emitLocal('app:socket:reconnected');
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id, setEmployees]);

    const accessKey = permissions
        ? permissions
              .map((p) => `${p.module}:${p.type}`)
              .sort()
              .join(',')
        : null;
    const seenAccessKeyRef = useRef(accessKey);
    useEffect(() => {
        const previous = seenAccessKeyRef.current;
        seenAccessKeyRef.current = accessKey;
        if (previous !== null && accessKey !== null && previous !== accessKey) {
            socket.emitLocal('app:socket:reconnected');
        }
    }, [accessKey]);

    useEffect(() => {
        return subscribeEmployeeUpdated((employee) => {
            if (userRef.current?.id !== employee.id) return;
            updateUser({
                name: employee.name,
                phone: employee.phone,
                designation: employee.designation ?? '',
                avatar_url: employee.avatar_url,
            });
            if (employee.permissions.length > 0) setPermissions(employee.permissions);
        });
    }, [subscribeEmployeeUpdated, updateUser, setPermissions]);

    const wipeSession = useCallback(() => {
        queueSignal.requestClear();
        queueSignal.requestSessionWipe();
        void operationQueue.clear();
        logout();
        navigate('CHECKLISTS');
        setEmployees([]);
        setWeeks([]);
        setHolidays([]);
        setClosures([]);
        setLeaves([]);
    }, [logout, navigate, setEmployees, setWeeks, setHolidays, setClosures, setLeaves]);

    useEffect(() => subscribeSessionInvalidated(wipeSession), [subscribeSessionInvalidated, wipeSession]);

    const avatarMenu = useMemo<OptionMenuItem[]>(() => {
        const items = AVATAR_MENU.map((item) =>
            item.id === 'logout' ? { ...item, disabled: undoQueuePending > 0 || opQueuePending } : item,
        );
        return isDesktop ? items : [NOTE_MENU_ITEM, ...items];
    }, [undoQueuePending, opQueuePending, isDesktop]);

    const handleAvatarMenuClick = useCallback(
        (item: OptionMenuItem) => {
            setAvatarAnchor(null);
            if (item.id === 'logout') wipeSession();
            else if (item.id === 'note') {
                if (!noteOpen && !isDesktop) closeMain();
                toggleNote();
            }
        },
        [wipeSession, noteOpen, isDesktop, closeMain, toggleNote],
    );

    return { avatarAnchor, setAvatarAnchor, avatarMenu, handleAvatarMenuClick };
}

export function useBusyIndicator(isBusy: boolean) {
    const [showBusy, setShowBusy] = useState(false);
    const busyStartRef = useRef<number | null>(null);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (isBusy) {
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
            busyStartRef.current = Date.now();
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setShowBusy(true);
        } else if (busyStartRef.current !== null) {
            const remaining = MIN_BUSY_MS - (Date.now() - busyStartRef.current);
            if (remaining <= 0) {
                busyStartRef.current = null;
                setShowBusy(false);
            } else {
                hideTimerRef.current = setTimeout(() => {
                    busyStartRef.current = null;
                    setShowBusy(false);
                }, remaining);
            }
        }
        return () => {
            if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
        };
    }, [isBusy]);

    return showBusy;
}
