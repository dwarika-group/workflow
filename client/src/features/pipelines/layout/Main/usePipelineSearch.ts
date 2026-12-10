import { useCallback, useEffect, useRef, useState } from 'react';
import { failureMessage } from 'services/apiClient';
import { mergeById, type PaginationMeta } from 'utils/pagination';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

type Order = 'NEWEST' | 'OLDEST';
type SearchPage<T> = { items: T[]; pagination: PaginationMeta };

export function usePipelineSearch<T extends { id: string }>(
    search: (query: string, page: number, order: Order) => Promise<SearchPage<T>>,
    order: Order,
    ownerId: string | null,
    active: boolean,
    enqueue: (options: EnqueueOptions) => void,
) {
    const [query, submit] = useState('');
    const [result, setResult] = useState<{ items: T[]; pagination: PaginationMeta } | null>(null);
    const request = useRef<symbol | null>(null);

    const load = useCallback(async (page: number, term: string) => {
        const token = Symbol();
        request.current = token;
        try {
            const next = await search(term, page, order);
            if (request.current !== token) return;
            setResult((prev) => ({
                items: page === 1 ? next.items : mergeById(prev?.items ?? [], next.items),
                pagination: next.pagination,
            }));
        } catch (error) {
            if (request.current === token) enqueue({ message: failureMessage(error, 'Search request failed') });
        } finally {
            if (request.current === token) request.current = null;
        }
    }, [enqueue, order, search]);

    const searchNow = (term: string) => {
        request.current = null;
        if (term !== query) {
            setResult(null);
            submit(term);
        } else if (term && active) {
            void load(1, term);
        }
    };

    useEffect(() => {
        setResult(null);
        if (active && query && ownerId) void load(1, query);
        return () => {
            request.current = null;
        };
    }, [active, load, ownerId, query]);

    const updateItems = (update: (items: T[]) => T[]) => {
        setResult((prev) => (prev ? { ...prev, items: update(prev.items) } : prev));
    };

    const loadMore = async () => {
        if (request.current || !result?.pagination.has_next) return;
        await load(result.pagination.current_page + 1, query);
    };

    return { query, searchNow, updateItems, result, loadMore };
}
