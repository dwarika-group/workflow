import { startTransition, useCallback, useMemo, useState } from 'react';
import { PAGINATION_MAX } from 'config/pagination';
import { startFakeAppBarBusy } from 'providers/LayoutProvider/LayoutProvider.model';
import { useNavigationContext } from 'routes/NavigationContext';
import type { ModuleId } from 'routes/NavigationContext';

export function useLocalPagination<T>(moduleId: ModuleId, items: readonly T[], resetKey?: unknown) {
    const { page } = useNavigationContext();
    const [state, setState] = useState({ resetKey, count: PAGINATION_MAX });
    if (state.resetKey !== resetKey) setState({ resetKey, count: PAGINATION_MAX });
    const count = state.resetKey === resetKey ? state.count : PAGINATION_MAX;
    const visibleItems = useMemo(() => items.slice(0, count), [items, count]);
    const hasNextPage = count < items.length;
    const loadMore = useCallback(() => {
        if (page === moduleId) startFakeAppBarBusy();
        startTransition(() => setState((current) => ({ ...current, count: current.count + PAGINATION_MAX })));
    }, [page, moduleId]);
    return { visibleItems, hasNextPage, loadMore };
}
