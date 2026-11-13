import { useState, useEffect, useCallback } from 'react';
import type { ModuleId } from 'routes/NavigationContext';
import type { SearchFilters } from 'providers/LayoutProvider';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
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
}: {
    page: ModuleId;
    filters: SearchFilters;
    query: string;
    onSearch: (cb: (q: string, f: SearchFilters) => void) => void;
    enqueue: (opts: { message: string }) => void;
    activeTabKind: TabKind;
    canWrite: boolean;
}) {
    const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    onSearch((q, f) => {
        const trimmed = q.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        Promise.all([
            ChecklistService.search(trimmed, 'unplanned', 1, f.order, f.year),
            ChecklistService.search(trimmed, 'repeating', 1, f.order, f.year),
            canWrite ? ChecklistService.search(trimmed, 'delegated', 1, f.order, f.year) : Promise.resolve(null),
        ])
            .then(([u, r, d]) => {
                setSearchResults({
                    unplanned: { tasks: u.tasks, page: 1, hasNext: u.pagination.has_next },
                    repeating: { tasks: r.tasks, page: 1, hasNext: r.pagination.has_next },
                    delegated: d
                        ? { tasks: d.tasks, page: 1, hasNext: d.pagination.has_next }
                        : { tasks: [], page: 1, hasNext: false },
                });
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
    });

    useEffect(() => {
        if (!searchQuery || page !== 'CHECKLISTS') return;
        Promise.all([
            ChecklistService.search(searchQuery, 'unplanned', 1, filters.order, filters.year),
            ChecklistService.search(searchQuery, 'repeating', 1, filters.order, filters.year),
            canWrite
                ? ChecklistService.search(searchQuery, 'delegated', 1, filters.order, filters.year)
                : Promise.resolve(null),
        ])
            .then(([u, r, d]) => {
                setSearchResults({
                    unplanned: { tasks: u.tasks, page: 1, hasNext: u.pagination.has_next },
                    repeating: { tasks: r.tasks, page: 1, hasNext: r.pagination.has_next },
                    delegated: d
                        ? { tasks: d.tasks, page: 1, hasNext: d.pagination.has_next }
                        : { tasks: [], page: 1, hasNext: false },
                });
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, filters.year]);

    useEffect(() => {
        if (!query.trim()) {
            setSearchResults(null);
            setSearchQuery('');
        }
    }, [query]);

    const handleSearchLoadMore = useCallback(async () => {
        if (!searchResults) return;
        const typeKey = activeTabKind;
        const current = searchResults[typeKey];
        if (!current.hasNext) return;
        const nextPage = current.page + 1;
        const result = await ChecklistService.search(searchQuery, typeKey, nextPage, filters.order, filters.year);
        setSearchResults((prev) => {
            if (!prev) return prev;
            return {
                ...prev,
                [typeKey]: {
                    tasks: [...prev[typeKey].tasks, ...result.tasks],
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                },
            };
        });
    }, [searchResults, searchQuery, activeTabKind, filters]);

    return { searchResults, setSearchResults, searchQuery, handleSearchLoadMore };
}
