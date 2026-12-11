import { safeGet, safeSet, STORAGE_KEY_PREFIX } from 'hooks/useLocalStorage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsDesktop } from 'hooks/useResponsive';
import { useAuthContext } from 'providers/AuthProvider';
import { apiInterceptor, operationQueue, queueSignal } from 'services/apiClient';
import { socket } from 'services/socketClient';
import { keepSocketAlive } from 'services/socketKeepAlive';
import { useMenuContext } from 'providers/MenuProvider';
import { useNoteContext } from 'providers/NoteProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useCalendarContext } from 'providers/CalendarProvider';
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
import { DEFAULT_FILTERS, MIN_BUSY_MS } from './LayoutProvider.model';
import { SEARCH_MAX_CHARS, setStoreQuery, getStoreQuery } from './queryStore';
import type {
    AppBarContextValue,
    ModuleSearchConfig,
    OrderToggleVisibility,
    SearchFilters,
} from './LayoutProvider.types';

const REGISTRY_DEFAULT_FILTERS: SearchFilters = { ...DEFAULT_FILTERS, year: 0 };

export function useSearchViewModel(page: ModuleId): AppBarContextValue {
    const [hint, setHint] = useState('Search…');
    const [searchEnabled, setSearchEnabledState] = useState(false);
    const [filtersEnabled, setFiltersEnabledState] = useState(false);
    const [filtersPersistent, setFiltersPersistentState] = useState(false);
    const [orderToggle, setOrderToggle] = useState<OrderToggleVisibility>(false);
    const [yearDisabled, setYearDisabledState] = useState(false);
    const [orderDisabled, setOrderDisabledState] = useState(false);

    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;

    const [filterScope, setFilterScopeState] = useState<SearchHistoryModule | undefined>();
    const filterModule = filterScope ?? page;
    const filterKey = `${employeeId ?? ''}:${filterModule}`;
    const registryYear = filterModule === 'EMPLOYEES' || filterModule === 'TIMETABLES' || filterModule === 'ATTENDANCE';
    const localYearKey = `${STORAGE_KEY_PREFIX}:${filterKey}:year`;
    const defaults = registryYear ? REGISTRY_DEFAULT_FILTERS : DEFAULT_FILTERS;
    const [storedFilters, setFiltersState] = useState<{ key: string; filters: SearchFilters } | null>(null);
    const filterRevision = useRef(0);
    const filters = storedFilters?.key === filterKey ? storedFilters.filters : defaults;
    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        const revision = filterRevision.current;
        getSearchFilters(employeeId, filterModule).then((stored) => {
            if (cancelled || revision !== filterRevision.current) return;
            const savedYear = registryYear ? safeGet(localYearKey, '') : '';
            const year = savedYear === '' ? (stored?.year ?? defaults.year) : Number(savedYear);
            setFiltersState({ key: filterKey, filters: { ...DEFAULT_FILTERS, ...stored, year } });
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, filterModule, filterKey, registryYear, localYearKey, defaults]);
    const setFilters = useCallback(
        (f: SearchFilters) => {
            filterRevision.current++;
            setFiltersState({ key: filterKey, filters: f });
            if (employeeId) {
                if (registryYear) safeSet(localYearKey, String(f.year));
                void setSearchFilters(employeeId, filterModule, f);
            }
        },
        [employeeId, filterKey, filterModule, registryYear, localYearKey],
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
        setOrderToggle(config.orderToggle ?? false);
        setYearDisabledState(config.yearDisabled ?? false);
        setOrderDisabledState(config.orderDisabled ?? false);
        setFilterScopeState(config.filterScope);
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
            filterRevision.current++;
            setFiltersState(null);
        });
    }, []);

    const pushHistory = useCallback(
        (q: string) => {
            const term = q.trim().toLowerCase().slice(0, SEARCH_MAX_CHARS);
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
            if (searchEnabledRef.current) pushHistory(getStoreQuery());
            setSearchTrigger((n) => n + 1);
        },
        [pushHistory],
    );
    const registerHint = useCallback((h: string) => setHint(h), []);
    const setSearchEnabled = useCallback((v: boolean) => setSearchEnabledState(v), []);
    const setFiltersEnabled = useCallback((v: boolean) => setFiltersEnabledState(v), []);
    const setFiltersPersistent = useCallback((v: boolean) => setFiltersPersistentState(v), []);
    const setYearDisabled = useCallback((v: boolean) => setYearDisabledState(v), []);
    const setFilterScope = useCallback((scope?: SearchHistoryModule) => setFilterScopeState(scope), []);
    const setOrderDisabled = useCallback((v: boolean) => setOrderDisabledState(v), []);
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
            orderToggle,
            yearDisabled,
            orderDisabled,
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
            setOrderToggle,
            setOrderDisabled,
            setFilterScope,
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
            orderToggle,
            yearDisabled,
            orderDisabled,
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
            setOrderToggle,
            setOrderDisabled,
            setFilterScope,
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
    const { isOpen: mainOpen } = useMenuContext();
    const { isOpen: noteOpen, setForViewport } = useNoteContext();
    const previousDesktop = useRef(isDesktop);
    useEffect(() => {
        // Mobile can display a single modal drawer. Keep this layout choice out of employee preferences.
        if (!isDesktop && mainOpen && noteOpen) setForViewport(false);
        if (isDesktop && !previousDesktop.current) setForViewport();
        previousDesktop.current = isDesktop;
    }, [isDesktop, mainOpen, noteOpen, setForViewport]);
}

export function useSessionSync() {
    const { user, permissions, signout, setPermissions, updateUser } = useAuthContext();
    const { setEmployees, subscribeEmployeeUpdated, subscribeSessionInvalidated } = useEmployeeContext();
    const { setWeeks, setHolidays, setClosures, setLeaves } = useCalendarContext();
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const [undoQueuePending, setUndoQueuePending] = useState(() => queueSignal.get());
    const [opQueuePending, setOpQueuePending] = useState(false);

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
            socket.emitLocal('app:socket:reconnected');
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id]);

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
                phone_code: employee.phone_code,
                designation: employee.designation ?? '',
                avatar_url: employee.avatar_url,
            });
            setPermissions(employee.permissions);
        });
    }, [subscribeEmployeeUpdated, updateUser, setPermissions]);

    const wipeSession = useCallback(() => {
        queueSignal.requestClear();
        queueSignal.requestSessionWipe();
        void operationQueue.clear();
        signout();
        setEmployees([]);
        setWeeks([]);
        setHolidays([]);
        setClosures([]);
        setLeaves([]);
    }, [signout, setEmployees, setWeeks, setHolidays, setClosures, setLeaves]);

    useEffect(() => subscribeSessionInvalidated(wipeSession), [subscribeSessionInvalidated, wipeSession]);

    const signoutDisabled = undoQueuePending > 0 || opQueuePending;
    const handleSignout = useCallback(() => {
        if (signoutDisabled) return;
        wipeSession();
    }, [signoutDisabled, wipeSession]);

    return { signoutDisabled, handleSignout };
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
