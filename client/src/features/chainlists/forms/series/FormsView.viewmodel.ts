import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthContext, useHasWriteAccess } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { SearchFilters } from 'providers/LayoutProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { mergeById } from 'utils/pagination';
import { failureMessage } from 'services/apiClient';
import { readFormsCache, writeFormsCache } from './FormsView.cache';
import { fetchForms, reloadFormsPages } from './FormsView.service';
import type { FormsPage } from './FormsView.types';

export function useFormsViewModel(active: boolean, order: SearchFilters['order']) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const write = useHasWriteAccess('CHAINLISTS');
    const { enqueue } = useToastContext();
    const cacheKey = `${write ? 'write' : 'read'}:name:${order}`;
    const [query, setQuery] = useState('');
    const [revision, refresh] = useState(0);
    const socketRevision = useSocketReconnectTick();
    const [snapshot, setSnapshot] = useState<{ key: string; result: FormsPage } | null>(null);
    const request = useRef<symbol | null>(null);
    const latestSnapshot = useRef(snapshot);
    const key = `${ownerId ?? ''}:${cacheKey}:${query}`;
    const result = snapshot?.key === key ? snapshot.result : null;

    const resetSearch = useCallback(() => setQuery(''), []);
    const search = useCallback(
        (value: string) => {
            const q = value.trim();
            if (q === query) refresh((value) => value + 1);
            else setQuery(q);
        },
        [query],
    );

    const saveSnapshot = useCallback(
        async (next: FormsPage, token: symbol) => {
            if (request.current !== token) return;
            const current = { key, result: next };
            latestSnapshot.current = current;
            setSnapshot(current);
            if (!query && ownerId) await writeFormsCache(ownerId, cacheKey, next);
        },
        [key, query, ownerId, cacheKey],
    );

    const requestFailed = useCallback(
        (error: unknown, token: symbol) => {
            if (request.current === token)
                enqueue({ message: failureMessage(error, query ? 'Search request failed' : 'Failed to load forms') });
        },
        [enqueue, query],
    );

    useEffect(() => {
        if (!active || !ownerId) return;
        const token = Symbol();
        request.current = token;
        const isCurrent = () => request.current === token;
        const reload = async () => {
            let current = latestSnapshot.current;
            if (current?.key !== key && !query) {
                const cached = await readFormsCache(ownerId, cacheKey);
                if (!isCurrent()) return;
                if (cached) {
                    current = { key, result: cached };
                    latestSnapshot.current = current;
                    setSnapshot(current);
                }
            }
            const throughPage = current?.key === key ? current.result.pagination.current_page : 1;
            const next = await reloadFormsPages((page) => fetchForms(order, page, query), throughPage, isCurrent);
            if (next) await saveSnapshot(next, token);
        };
        void reload()
            .catch((error: unknown) => requestFailed(error, token))
            .finally(() => {
                if (isCurrent()) request.current = null;
            });
        return () => {
            if (isCurrent()) request.current = null;
        };
    }, [active, ownerId, cacheKey, key, order, query, revision, socketRevision, saveSnapshot, requestFailed]);

    const loadMore = async () => {
        if (!active || request.current || !result?.pagination.has_next) return;
        const token = Symbol();
        request.current = token;
        try {
            const next = await fetchForms(order, result.pagination.current_page + 1, query);
            await saveSnapshot({ ...next, items: mergeById(result.items, next.items) }, token);
        } catch (error) {
            requestFailed(error, token);
        } finally {
            if (request.current === token) request.current = null;
        }
    };

    const removeProject = (id: string) => {
        request.current = null;
        const current = latestSnapshot.current;
        if (current) {
            const next = {
                ...current,
                result: {
                    ...current.result,
                    items: current.result.items.filter(({ project_id }) => project_id !== id),
                },
            };
            latestSnapshot.current = next;
            setSnapshot(next);
            if (ownerId && current.key === `${ownerId}:${cacheKey}:`) {
                void writeFormsCache(ownerId, cacheKey, next.result);
            }
        }
        refresh((value) => value + 1);
    };

    useSocketEvents(
        {
            'chainlists:reconcile': ({ endpoint, params }) => {
                if (params?.blueprintId || endpoint.startsWith('pipeline.')) refresh((value) => value + 1);
            },
            'chainlists:project:create': () => refresh((value) => value + 1),
            'chainlists:project:modify': () => refresh((value) => value + 1),
            'chainlists:project:remove': ({ id }) => removeProject(id),
            'chainlists:project:access:granted': () => refresh((value) => value + 1),
            'chainlists:project:access:revoked': ({ id }) => removeProject(id),
            'chainlists:project:form-setting:modify': () => refresh((value) => value + 1),
            'pipelines:blueprint:modify': () => refresh((value) => value + 1),
            'pipelines:blueprint:remove': () => refresh((value) => value + 1),
            'pipelines:step:create': () => refresh((value) => value + 1),
            'pipelines:step:modify': () => refresh((value) => value + 1),
            'pipelines:step:remove': () => refresh((value) => value + 1),
            'employees:modify': ({ profile_changed }) => {
                if (query && profile_changed) refresh((value) => value + 1);
            },
            'forms:change': (change) => {
                if (change.kind === 'schema') refresh((value) => value + 1);
            },
        },
        [ownerId, query, cacheKey],
    );

    return {
        items: result?.items ?? [],
        hasNextPage: result?.pagination.has_next ?? false,
        loadMore,
        search,
        resetSearch,
        query,
    };
}
