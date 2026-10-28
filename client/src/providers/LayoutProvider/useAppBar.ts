import { useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { useSearchContext } from './LayoutProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchHistoryModule } from 'hooks/useSearchHistory';
import type { SearchFilters, ModuleSearchConfig } from './LayoutProvider.types';
import { busySignal } from 'services/apiClient';
import { subscribeQuery, getStoreQuery } from './queryStore';

type FilterOpts = { persistent?: boolean; year?: boolean };
type EnabledConfig = { filter?: boolean | FilterOpts };

function parseEnabled(cfg?: boolean | EnabledConfig) {
    if (cfg === false) {
        return { searchEnabled: false, filtersEnabled: false, filtersPersistent: false, yearDisabled: false };
    }
    const filter = cfg === true || cfg == null ? undefined : (cfg as EnabledConfig).filter;
    if (filter === false) {
        return { searchEnabled: true, filtersEnabled: false, filtersPersistent: false, yearDisabled: false };
    }
    const f: FilterOpts = filter === true || filter == null ? {} : (filter as FilterOpts);
    return {
        searchEnabled: true,
        filtersEnabled: true,
        filtersPersistent: f.persistent ?? false,
        yearDisabled: f.year === false,
    };
}

export function useAppBar(moduleId: ModuleId) {
    const ctx = useSearchContext();
    const { page } = useNavigationContext();

    const query = useSyncExternalStore(subscribeQuery, () => (page === moduleId ? getStoreQuery() : ''));

    const onSearchRef = useRef<((q: string, f: SearchFilters) => void) | null>(null);
    const filtersRef = useRef(ctx.filters);
    const pageRef = useRef(page);
    useEffect(() => {
        filtersRef.current = ctx.filters;
    }, [ctx.filters]);
    useEffect(() => {
        pageRef.current = page;
    }, [page]);

    const { searchTrigger } = ctx;
    useEffect(() => {
        if (searchTrigger === 0 || !onSearchRef.current || page !== moduleId) return;
        onSearchRef.current(getStoreQuery(), filtersRef.current);
    }, [searchTrigger, page, moduleId]);

    const { applyModuleSearch } = ctx;
    useEffect(() => {
        if (page === moduleId) applyModuleSearch(moduleId);
    }, [page, moduleId, applyModuleSearch]);

    const setEnabled = useCallback(
        (cfg?: boolean | EnabledConfig) => {
            const p = parseEnabled(cfg);
            ctx.setSearchEnabled(p.searchEnabled);
            ctx.setFiltersEnabled(p.filtersEnabled);
            ctx.setFiltersPersistent(p.filtersPersistent);
            ctx.setYearDisabled(p.yearDisabled);
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ctx.setSearchEnabled, ctx.setFiltersEnabled, ctx.setFiltersPersistent, ctx.setYearDisabled],
    );

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const setHintText = useCallback((hint: string) => ctx.registerHint(hint), [ctx.registerHint]);

    const setHistorySource = useCallback(
        (id: SearchHistoryModule | null) => ctx.setHistorySource(id),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ctx.setHistorySource],
    );

    const onSearch = useCallback((cb: (q: string, f: SearchFilters) => void) => {
        onSearchRef.current = cb;
    }, []);

    const register = useCallback(
        (config: ModuleSearchConfig) => {
            ctx.registerModuleSearch(moduleId, config);
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [moduleId, ctx.registerModuleSearch],
    );

    const setBusyMode = useCallback(() => busySignal.push(), []);

    const setFakeBusy = useCallback(
        (ms = 1000) => {
            if (pageRef.current !== moduleId) return;
            const release = busySignal.push();
            setTimeout(release, ms);
        },
        [moduleId],
    );

    const search = useMemo(
        () => ({
            query,
            filters: ctx.filters,
            setEnabled,
            setHintText,
            setHistorySource,
            onSearch,
            register,
        }),
        [query, ctx.filters, setEnabled, setHintText, setHistorySource, onSearch, register],
    );

    return useMemo(() => ({ search, setBusyMode, setFakeBusy }), [search, setBusyMode, setFakeBusy]);
}
