import { useCallback, useEffect, useRef, useState } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { failureMessage } from 'services/apiClient';
import { jsonEqual, mergeById, type PaginationMeta } from 'utils/pagination';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';

type Order = 'NEWEST' | 'OLDEST';
type SearchPage<T> = { items: T[]; pagination: PaginationMeta };

export function usePipelineSearch<T extends { id: string }>(
    search: (query: string, page: number, order: Order) => Promise<SearchPage<T>>,
    order: Order,
    ownerId: string | null,
    active: boolean,
    source: T[],
    enqueue: (options: EnqueueOptions) => void,
    reconciliationTick: number,
) {
    const reconnectTick = useSocketReconnectTick();
    const [query, submit] = useState('');
    const [result, setResult] = useState<{ items: T[]; pagination: PaginationMeta } | null>(null);
    const baseline = useRef(new Map<string, T>());
    const latestSource = useRef(source);
    useEffect(() => {
        latestSource.current = source;
    }, [source]);
    const lastRefresh = useRef({ reconnectTick, reconciliationTick });
    const request = useRef<{ updates: ((items: T[]) => T[])[] } | null>(null);

    const load = useCallback(
        async (page: number, term: string) => {
            const token: NonNullable<typeof request.current> = { updates: [] };
            request.current = token;
            try {
                const next = await search(term, page, order);
                if (request.current !== token) return;
                const incoming = token.updates.reduce((items, update) => update(items), next.items);
                setResult((prev) => ({
                    items: page === 1 ? incoming : mergeById(prev?.items ?? [], incoming),
                    pagination: next.pagination,
                }));
            } catch (error) {
                if (request.current === token)
                    enqueue({ message: failureMessage(error, 'Failed to load search results') });
            } finally {
                if (request.current === token) request.current = null;
            }
        },
        [enqueue, order, search],
    );

    const searchNow = useCallback(
        (term: string, source: T[] = []) => {
            baseline.current = new Map(source.map((item) => [item.id, item]));
            request.current = null;
            if (term !== query) {
                setResult(null);
                submit(term);
            } else if (term && active) {
                void load(1, term);
            }
        },
        [active, load, query],
    );

    useEffect(() => {
        if (
            lastRefresh.current.reconnectTick !== reconnectTick ||
            lastRefresh.current.reconciliationTick !== reconciliationTick
        ) {
            lastRefresh.current = { reconnectTick, reconciliationTick };
            baseline.current = new Map(latestSource.current.map((item) => [item.id, item]));
        }
        setResult(null);
        if (active && query && ownerId) void load(1, query);
        return () => {
            request.current = null;
        };
    }, [active, load, ownerId, query, reconnectTick, reconciliationTick]);

    const seedSource = useCallback((items: T[]) => {
        for (const item of items) {
            if (!baseline.current.has(item.id)) baseline.current.set(item.id, item);
        }
    }, []);

    const updateItems = useCallback((update: (items: T[]) => T[]) => {
        request.current?.updates.push(update);
        setResult((prev) => (prev ? { ...prev, items: update(prev.items) } : prev));
    }, []);

    const matchingItems = useCallback(
        (source: T[], matches: (item: T) => boolean, pending?: ReadonlySet<string>) => {
            const live = source.filter((item) => {
                const previous = baseline.current.get(item.id);
                return pending?.has(item.id) || !previous || (previous !== item && !jsonEqual(previous, item));
            });
            const liveIds = new Set(live.map(({ id }) => id));
            return [...(result?.items ?? []).filter((item) => !liveIds.has(item.id)), ...live].filter(matches);
        },
        [result],
    );

    const loadMore = async () => {
        if (request.current || !result?.pagination.has_next) return;
        await load(result.pagination.current_page + 1, query);
    };

    return { query, searchNow, seedSource, updateItems, result, matchingItems, loadMore };
}
