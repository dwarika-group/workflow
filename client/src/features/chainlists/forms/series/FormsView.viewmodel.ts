import { sortPipelineNames } from '@shared/pipeline-search';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthContext, useHasWriteAccess } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import type { SearchFilters } from 'providers/LayoutProvider';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useStoredList } from 'hooks/useStoredList';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import type { PaginationMeta } from 'utils/pagination';
import { failureMessage } from 'services/apiClient';
import { FORMS_STORE, updateFormCards } from './FormsView.cache';
import { fetchForms, reloadFormsPages } from './FormsView.service';
import type { FormCard, FormsPage } from './FormsView.types';

const FIRST_PAGE: PaginationMeta = { current_page: 1, total_pages: 1, has_next: false };

export function useFormsViewModel(active: boolean, order: SearchFilters['order']) {
    const { user } = useAuthContext();
    const ownerId = user?.id;
    const write = useHasWriteAccess('CHAINLISTS');
    const { enqueue } = useToastContext();
    const [query, setQuery] = useState('');
    const [revision, refresh] = useState(0);
    const socketRevision = useSocketReconnectTick();
    const storedCards = useStoredList<FormCard>(ownerId ?? null, FORMS_STORE);
    const listKey = `${ownerId ?? ''}:${write ? 'write' : 'read'}:${order}`;
    const searchKey = `${listKey}:${query}`;
    const [listPage, setListPage] = useState<{ key: string; pagination: PaginationMeta } | null>(null);
    const [searchSnapshot, setSearchSnapshot] = useState<{ key: string; result: FormsPage } | null>(null);
    const request = useRef<symbol | null>(null);
    const latest = useRef({ listPage, searchSnapshot });
    useEffect(() => {
        latest.current = { listPage, searchSnapshot };
    }, [listPage, searchSnapshot]);

    const listPagination = listPage?.key === listKey ? listPage.pagination : null;
    const listItems = useMemo(() => sortPipelineNames(storedCards, order), [storedCards, order]);
    const result: FormsPage | null = query
        ? searchSnapshot?.key === searchKey
            ? searchSnapshot.result
            : null
        : listPagination || listItems.length
          ? { items: listItems, pagination: listPagination ?? FIRST_PAGE }
          : null;

    const resetSearch = useCallback(() => setQuery(''), []);
    const search = useCallback(
        (value: string) => {
            const q = value.trim();
            if (q === query) refresh((value) => value + 1);
            else setQuery(q);
        },
        [query],
    );

    const updateCards = useCallback(
        (update: (cards: FormCard[]) => FormCard[]) => (ownerId ? updateFormCards(ownerId, update) : Promise.resolve()),
        [ownerId],
    );

    const saveResult = useCallback(
        async (next: FormsPage, token: symbol, append: boolean) => {
            if (request.current !== token) return;
            if (query) {
                setSearchSnapshot((current) => ({
                    key: searchKey,
                    result:
                        append && current?.key === searchKey
                            ? { ...next, items: mergeById(current.result.items, next.items) }
                            : next,
                }));
                return;
            }
            await updateCards((cards) =>
                append ? mergeById(cards, next.items) : replaceByIdStable(cards, next.items, jsonEqual),
            );
            setListPage({ key: listKey, pagination: next.pagination });
        },
        [query, searchKey, listKey, updateCards],
    );

    const requestFailed = useCallback(
        (error: unknown, token: symbol) => {
            if (request.current === token)
                enqueue({
                    message: failureMessage(error, query ? 'Failed to load search results' : 'Failed to load forms'),
                });
        },
        [enqueue, query],
    );

    useEffect(() => {
        if (!active || !ownerId) return;
        const token = Symbol();
        request.current = token;
        const isCurrent = () => request.current === token;
        const { listPage: page, searchSnapshot: snapshot } = latest.current;
        const throughPage = query
            ? snapshot?.key === searchKey
                ? snapshot.result.pagination.current_page
                : 1
            : page?.key === listKey
              ? page.pagination.current_page
              : 1;
        void reloadFormsPages((page) => fetchForms(order, page, query), throughPage, isCurrent)
            .then((next) => (next ? saveResult(next, token, false) : undefined))
            .catch((error: unknown) => requestFailed(error, token))
            .finally(() => {
                if (isCurrent()) request.current = null;
            });
        return () => {
            if (isCurrent()) request.current = null;
        };
    }, [active, ownerId, listKey, searchKey, order, query, revision, socketRevision, saveResult, requestFailed]);

    const loadMore = async () => {
        if (!active || request.current || !result?.pagination.has_next) return;
        const token = Symbol();
        request.current = token;
        try {
            const next = await fetchForms(order, result.pagination.current_page + 1, query);
            await saveResult(next, token, true);
        } catch (error) {
            requestFailed(error, token);
        } finally {
            if (request.current === token) request.current = null;
        }
    };

    const removeProject = (id: string) => {
        request.current = null;
        void updateCards((cards) => cards.filter(({ project_id }) => project_id !== id));
        setSearchSnapshot(
            (current) =>
                current && {
                    ...current,
                    result: {
                        ...current.result,
                        items: current.result.items.filter(({ project_id }) => project_id !== id),
                    },
                },
        );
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
        [ownerId, query, updateCards],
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
