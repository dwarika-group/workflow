import { searchKeywords } from 'utils/searchKeywords';
import { useState, useMemo, useEffect, useRef, useCallback, startTransition } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import dayjs from 'utils/dayjs';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useModuleMode, useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar, useTimeFilters } from 'providers/LayoutProvider';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import {
    applyPageResult,
    jsonEqual,
    mergeById,
    replaceByIdStable,
    resolveAction,
    restoreById,
    settleTempItems,
} from 'utils/pagination';
import { useStoredList } from 'hooks/useStoredList';
import { usePendingChanges } from 'hooks/usePendingChanges';
import { BROADCASTS_STORE, updateBroadcasts } from './BroadcastLayout.cache';
import type { Employee } from 'providers/EmployeeProvider';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type {
    BroadcastDialogPayload,
    BroadcastViewRecord,
} from 'features/broadcasts/dialog/Main/BroadcastDialog.types';
import { BroadcastService } from 'features/broadcasts/service/BroadcastService';
import { serverFieldErrorsOf, useDialog } from 'components';
import { readTabId } from 'utils/tabs';
import { TABS, API_TAB_KEY, matchesBroadcast, orderBroadcasts } from './BroadcastLayout.model';
import type { BroadcastTabId } from './BroadcastLayout.model';
import type { BroadcastDialogInstance, SearchState } from './BroadcastLayout.types';
import { ApiEndpoint, failureMessage, operationQueue } from 'services/apiClient';

const withoutFrequency = (item: BroadcastItemData): BroadcastItemData => {
    const { frequency: _dropped, ...rest } = item.broadcast;
    return { ...item, broadcast: rest };
};

const EMPTY: BroadcastItemData[] = [];

type TabRecord<T> = Record<BroadcastTabId, T>;

const isInTab = (item: BroadcastItemData, tab: BroadcastTabId): boolean =>
    item.broadcast.is_scheduled === (tab === 'SCHEDULED');

export function useBroadcastLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('BROADCASTS');
    const { query, filters: searchFilters, register, onSearch } = appBar.search;
    const filters = useTimeFilters(searchFilters);
    const reconnectTick = useSocketReconnectTick();
    const { page } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('BROADCASTS');
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const { getEmployeeById } = useEmployeeContext();

    const broadcasts = useStoredList<BroadcastItemData>(employeeId, BROADCASTS_STORE);
    const [currentPage, setCurrentPage] = useState<TabRecord<number>>({ SCHEDULED: 1, SENT: 1 });
    const [hasNextPage, setHasNextPage] = useState<TabRecord<boolean>>({ SCHEDULED: false, SENT: false });
    const pendingAdd = useIdSet();
    const pendingChange = useIdSet();
    const employeeIdRef = useRef(employeeId);
    const [reloadTick, setReloadTick] = useState(0);
    const setBroadcasts = useCallback<Dispatch<SetStateAction<BroadcastItemData[]>>>((action) => {
        const owner = employeeIdRef.current;
        if (!owner) return;
        void updateBroadcasts(owner, (current) => (typeof action === 'function' ? action(current) : action));
    }, []);

    const broadcastDialog = useDialog<BroadcastDialogInstance>();

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.broadcast, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.broadcast, id);
    };
    const fetchedRef = useRef<TabRecord<boolean>>({ SCHEDULED: false, SENT: false });
    const activeFiltersRef = useRef<TabRecord<{ order: typeof filters.order } | null>>({
        SCHEDULED: null,
        SENT: null,
    });
    const pendingTempIdsRef = useRef<string[]>([]);
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);
    const liveRevision = useRef(0);
    const liveChanges = useRef(new Map<string, { revision: number; item: BroadcastItemData | null }>());
    const rememberChange = (id: string, item: BroadcastItemData | null) => {
        liveChanges.current.set(id, { revision: ++liveRevision.current, item });
    };
    const reconcileIncoming = useCallback((items: BroadcastItemData[], revision: number, includeUpdates: boolean) => {
        const updated = new Map(items.map((item) => [item.id, item]));
        for (const [id, change] of liveChanges.current) {
            if (change.revision <= revision) continue;
            if (change.item && includeUpdates) updated.set(id, change.item);
            else updated.delete(id);
        }
        return [...updated.values()];
    }, []);

    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    const [storedSearchResults, setSearchResults] = useState<SearchState | null>(null);
    const [submittedSearch, setSubmittedSearch] = useState<{ query: string } | null>(null);
    const searchQuery = submittedSearch?.query ?? '';
    const searchScope = useMemo(
        () => ({ submittedSearch, filters, employeeId, reconnectTick }),
        [submittedSearch, filters, employeeId, reconnectTick],
    );
    const searchScopeRef = useRef(searchScope);
    useEffect(() => {
        searchScopeRef.current = searchScope;
    }, [searchScope]);
    const searchResults = storedSearchResults?.scope === searchScope ? storedSearchResults : null;

    if (page === 'BROADCASTS') register({ searchEnabled: true, orderToggle: true, hint: 'Search broadcasts…' });

    onSearch((q) => setSubmittedSearch(q.trim() ? { query: q.trim() } : null));

    const searchedScopeRef = useRef<object | null>(null);
    useEffect(() => {
        if (!submittedSearch || page !== 'BROADCASTS') {
            searchedScopeRef.current = null;
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            return;
        }
        if (searchedScopeRef.current === searchScope) return;
        searchedScopeRef.current = searchScope;
        const isCurrent = () => searchedScopeRef.current === searchScope;
        const revision = liveRevision.current;
        const searchTab = (id: BroadcastTabId) =>
            BroadcastService.searchBroadcasts({ tab: API_TAB_KEY[id], q: submittedSearch.query, page: 1, ...filters });
        Promise.all([searchTab('SCHEDULED'), searchTab('SENT')])
            .then(([scheduled, sent]) => {
                if (!isCurrent()) return;
                setSearchResults({
                    scope: searchScope,
                    broadcasts: reconcileIncoming(mergeById(scheduled.broadcasts, sent.broadcasts), revision, false),
                    pages: {
                        SCHEDULED: {
                            page: scheduled.pagination.current_page,
                            hasNext: scheduled.pagination.has_next,
                        },
                        SENT: { page: sent.pagination.current_page, hasNext: sent.pagination.has_next },
                    },
                });
            })
            .catch((error) => {
                if (!isCurrent()) return;
                searchedScopeRef.current = null;
                enqueue({ message: failureMessage(error, 'Failed to load search results') });
            });
    }, [submittedSearch, filters, page, searchScope, enqueue, reconcileIncoming]);

    useEffect(() => {
        if (!query.trim()) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            setSubmittedSearch(null);
        }
    }, [query]);

    const handledTicksRef = useRef({ reconnectTick, reloadTick });
    useEffect(() => {
        const handled = handledTicksRef.current;
        if (handled.reconnectTick === reconnectTick && handled.reloadTick === reloadTick) return;
        handledTicksRef.current = { reconnectTick, reloadTick };
        fetchedRef.current = { SCHEDULED: false, SENT: false };
    }, [reconnectTick, reloadTick]);

    useEffect(
        () =>
            operationQueue.onReconciliation(
                ({ endpoint, status, params, data }) => {
                    if (endpoint === ApiEndpoint.broadcast.withdraw && (status === 204 || status === 404)) return;
                    const id = params?.id;
                    if (endpoint === ApiEndpoint.broadcast.discontinue && id && (status === 404 || data)) {
                        const current = status === 404 ? null : (data as BroadcastItemData);
                        liveChanges.current.set(id, { revision: ++liveRevision.current, item: current });
                        setBroadcasts((prev) =>
                            current ? mergeById(prev, [current]) : prev.filter((b) => b.id !== id),
                        );
                        setSearchResults((prev) =>
                            prev ? { ...prev, broadcasts: prev.broadcasts.filter((b) => b.id !== id) } : prev,
                        );
                        return;
                    }
                    setReloadTick((tick) => tick + 1);
                },
                ({ endpoint }) => endpoint.startsWith('broadcast.'),
            ),
        [setBroadcasts],
    );

    useEffect(() => {
        if (page !== 'BROADCASTS' || !employeeId) return;
        TABS.forEach(({ id }) => {
            const active = activeFiltersRef.current[id];
            const filterChanged = active !== null && active.order !== filters.order;
            if (fetchedRef.current[id] && !filterChanged) return;
            fetchedRef.current[id] = true;
            const requested = { order: filters.order };
            activeFiltersRef.current[id] = requested;
            const isCurrent = () => employeeIdRef.current === employeeId && activeFiltersRef.current[id] === requested;
            const revision = liveRevision.current;
            BroadcastService.getList({ tab: API_TAB_KEY[id], page: 1, ...requested })
                .then((result) => {
                    if (!isCurrent()) return;
                    const incoming = reconcileIncoming(result.broadcasts, revision, true);
                    const incomingIds = new Set(incoming.map((item) => item.id));
                    setBroadcasts((prev) => {
                        const temps = prev.filter((item) => pendingTempIdsRef.current.includes(item.id));
                        const listed = prev.filter((item) => !temps.includes(item));
                        const inTab = listed.filter((item) => isInTab(item, id));
                        const others = listed.filter((item) => !isInTab(item, id) && !incomingIds.has(item.id));
                        return [...replaceByIdStable(inTab, incoming, jsonEqual), ...others, ...temps];
                    });
                    setCurrentPage((prev) => ({ ...prev, [id]: result.pagination.current_page }));
                    setHasNextPage((prev) => ({ ...prev, [id]: result.pagination.has_next }));
                })
                .catch((error) => {
                    if (!isCurrent()) return;
                    fetchedRef.current[id] = false;
                    enqueue({ message: failureMessage(error, 'Failed to load broadcasts') });
                });
        });
    }, [page, employeeId, filters, enqueue, reconnectTick, reloadTick, reconcileIncoming, setBroadcasts]);

    const handleReachedEnd = useCallback(async () => {
        if (!hasNextPage[tab]) return;
        const loadedTab = tab;
        const requested = activeFiltersRef.current[loadedTab];
        if (!requested || requested.order !== filters.order) return;
        const revision = liveRevision.current;
        try {
            const result = await BroadcastService.getList({
                tab: API_TAB_KEY[loadedTab],
                page: currentPage[loadedTab] + 1,
                order: filters.order,
            });
            if (activeFiltersRef.current[loadedTab] !== requested) return;
            const incoming = reconcileIncoming(result.broadcasts, revision, true);
            applyPageResult(
                setBroadcasts,
                (action) =>
                    setCurrentPage((prev) => ({ ...prev, [loadedTab]: resolveAction(action, prev[loadedTab]) })),
                (action) =>
                    setHasNextPage((prev) => ({ ...prev, [loadedTab]: resolveAction(action, prev[loadedTab]) })),
                incoming,
                result.pagination,
                'bootstrap',
            );
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more broadcasts') });
        }
    }, [hasNextPage, currentPage, tab, filters, enqueue, reconcileIncoming, setBroadcasts]);

    const applyBroadcastUpdate = (broadcast: BroadcastItemData) => {
        rememberChange(broadcast.id, broadcast);
        setBroadcasts((prev) => mergeById(prev, [broadcast]));
        setSearchResults((prev) =>
            prev ? { ...prev, broadcasts: prev.broadcasts.filter(({ id }) => id !== broadcast.id) } : prev,
        );
    };

    const removeBroadcast = (id: string) => {
        rememberChange(id, null);
        setBroadcasts((prev) => prev.filter((b) => b.id !== id));
        setSearchResults((prev) => (prev ? { ...prev, broadcasts: prev.broadcasts.filter((b) => b.id !== id) } : prev));
    };

    useSocketEvents(
        {
            'broadcasts:create': ({ broadcast }) => {
                rememberChange(broadcast.id, broadcast);
                const isOwn = broadcast.employee_id === userRef.current?.id;
                const pendingTempIds = pendingTempIdsRef.current;
                setBroadcasts((prev) => {
                    if (prev.some((b) => b.id === broadcast.id)) return prev;
                    const temp = isOwn
                        ? prev.find(
                              (b) =>
                                  pendingTempIds.includes(b.id) && b.broadcast.message === broadcast.broadcast.message,
                          )
                        : undefined;
                    if (temp) return prev.map((b) => (b.id === temp.id ? broadcast : b));
                    return [...prev, broadcast];
                });
            },
            'broadcasts:withdraw': ({ id }) => removeBroadcast(id),
            'broadcasts:send': ({ broadcast }) => applyBroadcastUpdate(broadcast),
            'broadcasts:discontinue': ({ broadcast }) => applyBroadcastUpdate(broadcast),
        },
        [],
    );

    const handleSearchLoadMore = useCallback(async () => {
        const paging = searchResults?.pages[tab];
        if (!paging?.hasNext) return;
        const searchedTab = tab;
        const ownerId = employeeIdRef.current;
        const scope = searchScopeRef.current;
        const revision = liveRevision.current;
        const result = await BroadcastService.searchBroadcasts({
            tab: API_TAB_KEY[searchedTab],
            q: searchQuery,
            page: paging.page + 1,
            order: filters.order,
        });
        if (employeeIdRef.current !== ownerId || searchScopeRef.current !== scope) return;
        setSearchResults((prev) =>
            prev?.scope === scope
                ? {
                      scope,
                      broadcasts: mergeById(prev.broadcasts, reconcileIncoming(result.broadcasts, revision, false)),
                      pages: {
                          ...prev.pages,
                          [searchedTab]: { page: result.pagination.current_page, hasNext: result.pagination.has_next },
                      },
                  }
                : null,
        );
    }, [searchResults, searchQuery, tab, filters, reconcileIncoming]);

    const orderedBroadcasts = useMemo(() => orderBroadcasts(broadcasts, filters), [broadcasts, filters]);
    const scheduledBroadcasts = useMemo(
        () => orderedBroadcasts.filter((b) => b.broadcast.is_scheduled),
        [orderedBroadcasts],
    );
    const sentBroadcasts = useMemo(
        () => orderedBroadcasts.filter((b) => !b.broadcast.is_scheduled),
        [orderedBroadcasts],
    );
    const listedBroadcasts = tab === 'SCHEDULED' ? scheduledBroadcasts : sentBroadcasts;
    const pendingSearchHits = usePendingChanges(employeeId, BROADCASTS_STORE, searchResults?.broadcasts ?? EMPTY);
    const tabBroadcasts = useMemo(() => {
        if (!searchQuery) return listedBroadcasts;
        const keywords = searchKeywords(searchQuery);
        return orderBroadcasts(
            mergeById(
                pendingSearchHits.map((item) => (pendingChange.ids.has(item.id) ? withoutFrequency(item) : item)),
                listedBroadcasts.filter((item) => matchesBroadcast(item, keywords, getEmployeeById)),
            ).filter((item) => item.broadcast.is_scheduled === (tab === 'SCHEDULED')),
            filters,
        );
    }, [pendingSearchHits, listedBroadcasts, searchQuery, getEmployeeById, tab, filters, pendingChange.ids]);
    const tabHasNext = searchQuery ? (searchResults?.pages[tab].hasNext ?? false) : hasNextPage[tab];

    useEffect(() => {
        if (page === 'BROADCASTS' && !searchQuery && tabBroadcasts.length === 0 && hasNextPage[tab])
            void handleReachedEnd();
    }, [page, searchQuery, tabBroadcasts.length, hasNextPage, tab, handleReachedEnd]);

    const buildOptimisticBroadcast = useCallback(
        (tempId: string, payload: BroadcastDialogPayload): BroadcastItemData => {
            const scheduleAt = payload.scheduled_at
                ? dayjs.tz(`${payload.scheduled_at.date}T${payload.scheduled_at.time}:00`).toISOString()
                : undefined;
            return {
                id: tempId,
                employee_id: user?.id ?? '',
                broadcast: {
                    is_scheduled: true,
                    message: payload.content,
                    recipient_ids: payload.recipients.map((r) => r.id),
                    cc_family: payload.cc_family,
                    created_at: new Date().toISOString(),
                    ...(scheduleAt ? { scheduled_at: scheduleAt } : {}),
                    ...(payload.frequency ? { frequency: payload.frequency } : {}),
                },
            };
        },
        [user],
    );

    const handleSend = (payload: BroadcastDialogPayload, close: () => void) => {
        const tempId = `temp_${Date.now()}`;
        const optimistic = buildOptimisticBroadcast(tempId, payload);

        setBroadcasts((prev) => (filters.order === 'NEW' ? [optimistic, ...prev] : [...prev, optimistic]));
        pendingAdd.add(tempId);
        pendingTempIdsRef.current.push(tempId);
        close();
        let queued = false;

        enqueueUndoable(enqueue, {
            message: 'Broadcast will be scheduled',
            failure: 'Failed to schedule broadcast',
            commit: () =>
                BroadcastService.create(
                    {
                        recipients: payload.recipients.map((r) => r.id),
                        message: payload.content,
                        cc_family: payload.cc_family,
                        scheduled_at: optimistic.broadcast.scheduled_at,
                        frequency: payload.frequency,
                    },
                    [tempId],
                ),
            onSuccess: (created) => {
                if (created === undefined) {
                    queued = true;
                    return;
                }
                if (created) setBroadcasts((prev) => settleTempItems(prev, [tempId], [created]));
                else setBroadcasts((prev) => prev.filter((b) => b.id !== tempId));
            },
            revert: () => setBroadcasts((prev) => prev.filter((b) => b.id !== tempId)),
            pending: [{ employeeId, store: BROADCASTS_STORE, ids: [tempId] }],
            settle: () => {
                if (queued) return;
                pendingAdd.remove(tempId);
                pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => id !== tempId);
            },
            reopen: (error) =>
                broadcastDialog.open({
                    mode: 'compose',
                    broadcastId: null,
                    viewRecord: null,
                    composeData: payload,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const findBroadcast = (id: string) =>
        broadcasts.find((b) => b.id === id) ?? searchResults?.broadcasts.find((b) => b.id === id);

    const updateEverywhere = (update: (list: BroadcastItemData[]) => BroadcastItemData[]) => {
        setBroadcasts(update);
        setSearchResults((prev) => (prev ? { ...prev, broadcasts: update(prev.broadcasts) } : prev));
    };

    const handleWithdraw = (id: string) => {
        const target = findBroadcast(id);
        if (!target) return;
        const listIndex = broadcasts.findIndex((b) => b.id === id);
        const searchIndex = searchResults?.broadcasts.findIndex((b) => b.id === id) ?? -1;
        const searchScope = searchScopeRef.current;

        updateEverywhere((list) => list.filter((b) => b.id !== id));

        enqueueUndoable(enqueue, {
            message: 'Broadcast will be withdrawn',
            failure: 'Failed to withdraw broadcast',
            commit: () => BroadcastService.withdraw(id),
            onSuccess: () => removeBroadcast(id),
            pending: [{ employeeId, store: BROADCASTS_STORE, ids: [id] }],
            revert: () => {
                if (listIndex !== -1) setBroadcasts((list) => restoreById(list, target, listIndex));
                if (searchIndex !== -1 && searchScopeRef.current === searchScope)
                    setSearchResults((prev) =>
                        prev ? { ...prev, broadcasts: restoreById(prev.broadcasts, target, searchIndex) } : prev,
                    );
            },
        });
    };

    const handleDiscontinue = (id: string) => {
        const target = findBroadcast(id);
        if (!target) return;

        if (target.broadcast.is_scheduled) {
            handleWithdraw(id);
            return;
        }

        const previousFrequency = target.broadcast.frequency;
        const clearFrequency = (b: BroadcastItemData) => (b.id === id ? withoutFrequency(b) : b);
        const restoreFrequency = (b: BroadcastItemData) =>
            b.id === id ? { ...b, broadcast: { ...b.broadcast, frequency: previousFrequency } } : b;

        updateEverywhere((list) => list.map(clearFrequency));
        pendingChange.add(id);

        enqueueUndoable(enqueue, {
            message: 'Broadcast will be discontinued',
            failure: 'Failed to discontinue broadcast',
            commit: () => BroadcastService.discontinue(id),
            onSuccess: (broadcast) => {
                if (broadcast === undefined) return;
                if (broadcast) applyBroadcastUpdate(broadcast);
                else removeBroadcast(id);
            },
            revert: () => updateEverywhere((list) => list.map(restoreFrequency)),
            pending: broadcasts.some((b) => b.id === id) ? [{ employeeId, store: BROADCASTS_STORE, ids: [id] }] : [],
            settle: () => pendingChange.remove(id),
        });
    };

    const toViewRecord = (target: BroadcastItemData): BroadcastViewRecord => ({
        message: target.broadcast.message,
        recipients: target.broadcast.recipient_ids.map((id) => getEmployeeById(id)?.name ?? ''),
        cc_family: target.broadcast.cc_family,
        scheduled_at: target.broadcast.scheduled_at,
        executed_at: target.broadcast.executed_at,
        is_scheduled: target.broadcast.is_scheduled,
        frequency: target.broadcast.frequency,
    });

    const handlePreview = async (id: string): Promise<void> => {
        const target = findBroadcast(id);
        if (!target) return Promise.resolve();
        broadcastDialog.open({ mode: 'view', broadcastId: id, viewRecord: toViewRecord(target), composeData: null });
    };

    const viewRecordOf = ({ mode, broadcastId, viewRecord }: BroadcastDialogInstance) => {
        if (mode !== 'view') return undefined;
        const target = broadcastId ? findBroadcast(broadcastId) : undefined;
        return target ? toViewRecord(target) : (viewRecord ?? undefined);
    };

    const handleResend = (id: string) => {
        const target = findBroadcast(id);
        if (!target) return;
        const resolvedRecipients = target.broadcast.recipient_ids
            .map((id) => getEmployeeById(id))
            .filter((e): e is Employee => e !== undefined);
        broadcastDialog.open({
            mode: 'compose',
            broadcastId: id,
            viewRecord: null,
            composeData: {
                recipients: resolvedRecipients,
                cc_family: target.broadcast.cc_family,
                content: target.broadcast.message,
                scheduled_at: undefined,
            },
        });
    };

    const lockedIds = useMemo(
        () => (pendingChange.ids.size === 0 ? pendingAdd.ids : new Set([...pendingAdd.ids, ...pendingChange.ids])),
        [pendingAdd.ids, pendingChange.ids],
    );

    return {
        canWrite,
        writeLocked,
        tab,
        setTab,
        tabBroadcasts,
        tabHasNext,
        scheduledBroadcasts,
        broadcastDialog,
        viewRecordOf,
        pendingAddIds: lockedIds,
        handleSend,
        handleWithdraw,
        handleDiscontinue,
        handlePreview,
        handleResend,
        handleReachedEnd: searchQuery ? handleSearchLoadMore : handleReachedEnd,
    };
}
