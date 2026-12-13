import { projectExcludesEmployee } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthContext, useHasWriteAccess } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { SearchFilters } from 'providers/LayoutProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { mergeById } from 'utils/pagination';
import { failureMessage } from 'services/apiClient';
import { invalidateFormsCache, readFormsCache, writeFormsCache } from './FormsView.cache';
import { fetchForms } from './FormsView.service';
import type { FormsPage } from './FormsView.types';

export function useFormsViewModel(active: boolean, order: SearchFilters['order']) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const write = useHasWriteAccess('CHAINLISTS');
    const { enqueue } = useToastContext();
    const cacheKey = `${write ? 'write' : 'read'}:${order}`;
    const [query, setQuery] = useState('');
    const [revision, refresh] = useState(0);
    const socketRevision = useSocketReconnectTick();
    const [snapshot, setSnapshot] = useState<{ key: string; result: FormsPage } | null>(null);
    const request = useRef<symbol | null>(null);
    const key = `${ownerId ?? ''}:${cacheKey}:${query}`;
    const result = snapshot?.key === key ? snapshot.result : null;

    const resetSearch = useCallback(() => setQuery(''), []);
    const search = (value: string) => {
        const q = value.trim();
        if (q === query) refresh((value) => value + 1);
        else setQuery(q);
    };

    const load = useCallback(
        async (page: number, previous: FormsPage | null, token: symbol) => {
            try {
                const response = await fetchForms(order, page, query);
                if (request.current !== token) return;
                const next = {
                    ...response,
                    items: page === 1 ? response.items : mergeById(previous?.items ?? [], response.items),
                };
                setSnapshot({ key, result: next });
                if (!query && ownerId) await writeFormsCache(ownerId, cacheKey, next);
            } catch (error) {
                if (request.current === token)
                    enqueue({
                        message: failureMessage(error, query ? 'Search request failed' : 'Failed to load forms'),
                    });
            } finally {
                if (request.current === token) request.current = null;
            }
        },
        [order, query, key, ownerId, cacheKey, enqueue],
    );

    useEffect(() => {
        if (!active || !ownerId) return;
        const token = Symbol();
        request.current = token;
        if (!query) {
            void readFormsCache(ownerId, cacheKey).then((cached) => {
                if (cached && request.current === token)
                    setSnapshot((current) => (current?.key === key ? current : { key, result: cached }));
            });
        }
        void load(1, null, token);
        return () => {
            request.current = null;
        };
    }, [active, ownerId, cacheKey, key, load, query, revision, socketRevision]);

    const loadMore = async () => {
        if (!active || request.current || !result?.pagination.has_next) return;
        const token = Symbol();
        request.current = token;
        await load(result.pagination.current_page + 1, result, token);
    };

    const removeProject = (id: string) => {
        request.current = null;
        setSnapshot(
            (current) =>
                current && {
                    ...current,
                    result: {
                        ...current.result,
                        items: current.result.items.filter(({ project_id }) => project_id !== id),
                    },
                },
        );
        if (ownerId) void invalidateFormsCache(ownerId);
        refresh((value) => value + 1);
    };

    useSocketEvents(
        {
            'pipelines:project:create': () => refresh((value) => value + 1),
            'pipelines:project:modify': ({ project }) => {
                if (projectExcludesEmployee(project, ownerId ?? null)) removeProject(project.id);
                else refresh((value) => value + 1);
            },
            'pipelines:project:remove': ({ id }) => removeProject(id),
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
        [ownerId, query],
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
