import { startTransition, useState, useEffect, useCallback, useRef } from 'react';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchFilters, TimeFilters } from 'providers/LayoutProvider';
import { toTimeOrder } from 'utils/sortOrder';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';
import type { SearchResults } from './ChecklistLayout.types';
import { TABS, heldSearchTasks, withHeldSearchTasks } from './ChecklistLayout.model';
import type { SearchHold } from './ChecklistLayout.model';
import { failureMessage } from 'services/apiClient';

type TabKind = (typeof TABS)[number]['kind'];
type SearchState = { term: string; results: SearchResults } | null;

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
    filters: TimeFilters;
    query: string;
    onSearch: (cb: (q: string, f: SearchFilters) => void) => void;
    enqueue: (opts: { message: string }) => void;
    activeTabKind: TabKind;
    canWrite: boolean;
    reconnectTick: number;
}) {
    const [searchState, setSearchState] = useState<SearchState>(null);
    const searchResults = searchState?.results ?? null;
    const [searchQuery, setSearchQuery] = useState('');
    const latestState = useRef<SearchState>(null);
    const holds = useRef<SearchHold[]>([]);

    useEffect(() => {
        latestState.current = searchState;
        if (!searchState) return;
        holds.current.forEach((hold) => {
            if (hold.term === searchState.term) hold.tasks = heldSearchTasks(searchState.results, hold.match);
        });
    }, [searchState]);

    const setSearchResults = useCallback(
        (update: (prev: SearchResults | null) => SearchResults | null) =>
            setSearchState((prev) => {
                if (!prev) return prev;
                const results = update(prev.results);
                if (results === prev.results) return prev;
                return results && { term: prev.term, results };
            }),
        [],
    );

    const holdSearchedTasks = useCallback((match: SearchHold['match']) => {
        const state = latestState.current;
        if (!state) return () => {};
        const hold: SearchHold = { term: state.term, match, tasks: heldSearchTasks(state.results, match) };
        holds.current = [...holds.current, hold];
        return () => {
            holds.current = holds.current.filter((entry) => entry !== hold);
        };
    }, []);

    const isHeld = useCallback(
        (term: string, task: TaskItemData) => holds.current.some((hold) => hold.term === term && hold.match(task)),
        [],
    );

    const activeSearch = useRef<{
        term: string;
        order: TimeFilters['order'];
        pending: Map<TabKind, TaskItemData[]> | null;
    } | null>(null);
    const getSearchTerm = useCallback(() => activeSearch.current?.term, []);

    const runSearch = (term: string, filter: TimeFilters) => {
        const request = { term, order: filter.order, pending: new Map<TabKind, TaskItemData[]>() };
        activeSearch.current = request;
        return Promise.all([
            ChecklistService.search(term, 'unplanned', 1, filter.order),
            ChecklistService.search(term, 'repeating', 1, filter.order),
            canWrite ? ChecklistService.search(term, 'delegated', 1, filter.order) : Promise.resolve(null),
        ])
            .then(([u, r, d]) => {
                if (activeSearch.current !== request) return;
                const pending = request.pending;
                const includePending = (kind: TabKind, tasks: TaskItemData[]) => [
                    ...new Map([...tasks, ...(pending?.get(kind) ?? [])].map((task) => [task.id, task])).values(),
                ];
                activeSearch.current.pending = null;
                setSearchState((prev) => {
                    const tasksOf = (kind: TabKind, tasks: TaskItemData[]) =>
                        withHeldSearchTasks(
                            includePending(kind, tasks),
                            holds.current
                                .filter((hold) => hold.term === term)
                                .map((hold) => ({
                                    match: hold.match,
                                    tasks: prev?.term === term ? prev.results[kind].tasks : hold.tasks[kind],
                                })),
                        );
                    return {
                        term,
                        results: {
                            unplanned: {
                                tasks: tasksOf('unplanned', u.tasks),
                                page: 1,
                                hasNext: u.pagination.has_next,
                            },
                            repeating: {
                                tasks: tasksOf('repeating', r.tasks),
                                page: 1,
                                hasNext: r.pagination.has_next,
                            },
                            delegated: {
                                tasks: tasksOf('delegated', d?.tasks ?? []),
                                page: 1,
                                hasNext: d?.pagination.has_next ?? false,
                            },
                        },
                    };
                });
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
            setSearchState(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        void runSearch(trimmed, { order: toTimeOrder(f.order) });
    });

    useEffect(() => {
        if (searchQuery && page === 'CHECKLISTS') void runSearch(searchQuery, filters);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, reconnectTick, canWrite]);

    useEffect(() => {
        if (!query.trim() || page !== 'CHECKLISTS') {
            activeSearch.current = null;
            startTransition(() => {
                setSearchState(null);
                setSearchQuery('');
            });
        }
    }, [query, page]);

    const refreshAssignedTask = useCallback(
        async (typeKey: TabKind, id: string) => {
            const request = activeSearch.current;
            if (!request) return;
            const { term, order } = request;
            const result = await ChecklistService.search(term, typeKey, 1, order, id);
            if (activeSearch.current !== request) return;
            const tasks = result.tasks.filter((task) => !isHeld(term, task));
            if (request.pending) {
                request.pending.set(typeKey, [...(request.pending.get(typeKey) ?? []), ...tasks]);
                return;
            }
            setSearchResults((prev) => {
                if (!prev) return prev;
                const current = prev[typeKey];
                if (
                    current.tasks.some((task) => task.id === id && isHeld(term, task)) ||
                    tasks.length < result.tasks.length
                )
                    return prev;
                return {
                    ...prev,
                    [typeKey]: {
                        ...current,
                        tasks: [...current.tasks.filter((task) => task.id !== id), ...tasks],
                    },
                };
            });
        },
        [isHeld, setSearchResults],
    );

    const handleSearchLoadMore = useCallback(async () => {
        if (!searchResults) return;
        const typeKey = activeTabKind;
        const current = searchResults[typeKey];
        if (!current.hasNext) return;
        const nextPage = current.page + 1;
        const request = activeSearch.current;
        const result = await ChecklistService.search(searchQuery, typeKey, nextPage, filters.order);
        if (activeSearch.current !== request) return;
        const tasks = result.tasks.filter((task) => !isHeld(searchQuery, task));
        setSearchResults((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                [typeKey]: {
                    tasks: [...new Map([...prev[typeKey].tasks, ...tasks].map((task) => [task.id, task])).values()],
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                },
            };
        });
    }, [searchResults, searchQuery, activeTabKind, filters.order, isHeld, setSearchResults]);

    const refreshActiveSearch = () => {
        const request = activeSearch.current;
        if (request) void runSearch(request.term, { ...filters, order: request.order });
    };

    return {
        searchResults,
        setSearchResults,
        holdSearchedTasks,
        searchQuery,
        handleSearchLoadMore,
        refreshAssignedTask,
        getSearchTerm,
        refreshActiveSearch,
    };
}
