import { startTransition, useState, useEffect, useCallback, useRef } from 'react';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchFilters } from 'providers/LayoutProvider';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';
import type { SearchResults } from './ChecklistLayout.types';
import { TABS } from './ChecklistLayout.model';
import { failureMessage } from 'services/apiClient';

type TabKind = (typeof TABS)[number]['kind'];

export function useChecklistSearch({
    page,
    filters,
    query,
    onSearch,
    enqueue,
    activeTabKind,
    canWrite,
    reconnectTick,
}: {
    page: ModuleId;
    filters: SearchFilters;
    query: string;
    onSearch: (cb: (q: string, f: SearchFilters) => void) => void;
    enqueue: (opts: { message: string }) => void;
    activeTabKind: TabKind;
    canWrite: boolean;
    reconnectTick: number;
}) {
    const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    const activeSearch = useRef<{
        term: string;
        order: SearchFilters['order'];
        pending: Map<TabKind, TaskItemData[]> | null;
    } | null>(null);
    const getSearchTerm = useCallback(() => activeSearch.current?.term, []);

    const runSearch = (term: string, filter: SearchFilters) => {
        const request = { term, order: filter.order, pending: new Map<TabKind, TaskItemData[]>() };
        activeSearch.current = request;
        return Promise.all([
            ChecklistService.search(term, 'unplanned', 1, filter.order),
            ChecklistService.search(term, 'repeating', 1, filter.order),
            canWrite ? ChecklistService.search(term, 'delegated', 1, filter.order) : Promise.resolve(null),
        ])
            .then(([u, r, d]) => {
                if (activeSearch.current !== request) return;
                const includePending = (kind: TabKind, tasks: TaskItemData[]) => [
                    ...new Map(
                        [...tasks, ...(request.pending.get(kind) ?? [])].map((task) => [task.id, task]),
                    ).values(),
                ];
                const results: SearchResults = {
                    unplanned: { tasks: includePending('unplanned', u.tasks), page: 1, hasNext: u.pagination.has_next },
                    repeating: { tasks: includePending('repeating', r.tasks), page: 1, hasNext: r.pagination.has_next },
                    delegated: {
                        tasks: includePending('delegated', d?.tasks ?? []),
                        page: 1,
                        hasNext: d?.pagination.has_next ?? false,
                    },
                };
                activeSearch.current.pending = null;
                setSearchResults(results);
            })
            .catch((error) => {
                if (activeSearch.current === request)
                    enqueue({ message: failureMessage(error, 'Failed to load search results') });
            });
    };

    onSearch((q, f) => {
        const trimmed = q.trim();
        if (!trimmed) {
            activeSearch.current = null;
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        void runSearch(trimmed, f);
    });

    useEffect(() => {
        if (searchQuery && page === 'CHECKLISTS') void runSearch(searchQuery, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, reconnectTick, canWrite]);

    useEffect(() => {
        if (!query.trim() || page !== 'CHECKLISTS') {
            activeSearch.current = null;
            startTransition(() => {
                setSearchResults(null);
                setSearchQuery('');
            });
        }
    }, [query, page]);

    const refreshAssignedTask = useCallback(async (typeKey: TabKind, id: string) => {
        const request = activeSearch.current;
        if (!request) return;
        const { term, order } = request;
        const result = await ChecklistService.search(term, typeKey, 1, order, id);
        if (activeSearch.current !== request) return;
        if (request.pending) {
            request.pending.set(typeKey, [...(request.pending.get(typeKey) ?? []), ...result.tasks]);
            return;
        }
        setSearchResults((prev) => {
            if (!prev) return prev;
            const current = prev[typeKey];
            return {
                ...prev,
                [typeKey]: {
                    ...current,
                    tasks: [...current.tasks.filter((task) => task.id !== id), ...result.tasks],
                },
            };
        });
    }, []);

    const handleSearchLoadMore = useCallback(async () => {
        if (!searchResults) return;
        const typeKey = activeTabKind;
        const current = searchResults[typeKey];
        if (!current.hasNext) return;
        const nextPage = current.page + 1;
        const request = activeSearch.current;
        const result = await ChecklistService.search(searchQuery, typeKey, nextPage, filters.order);
        if (activeSearch.current !== request) return;
        setSearchResults((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                [typeKey]: {
                    tasks: [
                        ...new Map([...prev[typeKey].tasks, ...result.tasks].map((task) => [task.id, task])).values(),
                    ],
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                },
            };
        });
    }, [searchResults, searchQuery, activeTabKind, filters.order]);

    const refreshActiveSearch = () => {
        const request = activeSearch.current;
        if (request) void runSearch(request.term, { ...filters, order: request.order });
    };

    return {
        searchResults,
        setSearchResults,
        searchQuery,
        handleSearchLoadMore,
        refreshAssignedTask,
        getSearchTerm,
        refreshActiveSearch,
    };
}
