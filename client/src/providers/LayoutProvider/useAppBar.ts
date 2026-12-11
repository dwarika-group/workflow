import { useEffect, useMemo, useRef, useCallback, useSyncExternalStore } from 'react';
import { useSearchContext } from './LayoutProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchHistoryModule } from 'hooks/useSearchHistory';
import type { SearchFilters, ModuleSearchConfig, OrderToggleVisibility } from './LayoutProvider.types';
import { busySignal } from 'services/apiClient';
import { startFakeAppBarBusy } from './LayoutProvider.model';
import { subscribeQuery, getStoreQuery } from './queryStore';

type EnabledConfig = { search?: boolean; orderToggle?: OrderToggleVisibility };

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
    const applyRegisteredConfig = useCallback(() => {
        if (page === moduleId) applyModuleSearch(moduleId);
    }, [page, moduleId, applyModuleSearch]);
    useEffect(applyRegisteredConfig, [applyRegisteredConfig]);

    const setEnabled = useCallback(
        (cfg?: boolean | EnabledConfig) => {
            ctx.setSearchEnabled(cfg !== false && (typeof cfg !== 'object' || cfg.search !== false));
            if (typeof cfg === 'object' && cfg.orderToggle !== undefined) ctx.setOrderToggle(cfg.orderToggle);
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [ctx.setSearchEnabled, ctx.setOrderToggle],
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
        (ms?: number) => {
            if (pageRef.current === moduleId) startFakeAppBarBusy(ms);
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
            applyRegisteredConfig,
        }),
        [query, ctx.filters, setEnabled, setHintText, setHistorySource, onSearch, register, applyRegisteredConfig],
    );

    return useMemo(() => ({ search, setBusyMode, setFakeBusy }), [search, setBusyMode, setFakeBusy]);
}
