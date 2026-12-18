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
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { applyPageResult, jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import { useStoredList } from 'hooks/useStoredList';
import { BROADCASTS_STORE, updateBroadcasts } from './BroadcastLayout.cache';
import type { Employee } from 'providers/EmployeeProvider';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type {
    BroadcastDialogPayload,
    BroadcastViewRecord,
} from 'features/broadcasts/dialog/Main/BroadcastDialog.types';
import { BroadcastService } from 'features/broadcasts/service/BroadcastService';
import { useContentDialogServerErrors } from 'components';
import { readTabId } from 'utils/tabs';
import { TABS, API_TAB_KEY, matchesBroadcast, orderBroadcasts } from './BroadcastLayout.model';
import type { DialogMode, SearchState } from './BroadcastLayout.types';
import { ApiEndpoint, failureMessage, operationQueue } from 'services/apiClient';

export function useBroadcastLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('BROADCASTS');
    const { query, filters, register, onSearch } = appBar.search;
    const reconnectTick = useSocketReconnectTick();
    const { page } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('BROADCASTS');
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const { getEmployeeById } = useEmployeeContext();

    const broadcasts = useStoredList<BroadcastItemData>(employeeId, BROADCASTS_STORE);
    const [currentPage, setCurrentPage] = useState(1);
    const [hasNextPage, setHasNextPage] = useState(false);
    const pendingAdd = useIdSet();
    const pendingChange = useIdSet();
    const employeeIdRef = useRef(employeeId);
    const [reloadTick, setReloadTick] = useState(0);
    const setBroadcasts = useCallback<Dispatch<SetStateAction<BroadcastItemData[]>>>((action) => {
        const owner = employeeIdRef.current;
        if (!owner) return;
        void updateBroadcasts(owner, (current) => (typeof action === 'function' ? action(current) : action));
    }, []);

    const [dialogOpen, setDialogOpen] = useState(false);
    const [dialogMode, setDialogMode] = useState<DialogMode>('compose');
    const [dialogBroadcastId, setDialogBroadcastId] = useState<string | null>(null);
    const [viewRecord, setViewRecord] = useState<BroadcastViewRecord | null>(null);
    const [composeData, setComposeData] = useState<BroadcastDialogPayload | null>(null);
    const composeServerErrors = useContentDialogServerErrors();

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.broadcast, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.broadcast, id);
    };
    const fetchedRef = useRef(false);
    const activeFiltersRef = useRef<{ order: typeof filters.order } | null>(null);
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
        () => ({ submittedSearch, tab, filters, employeeId, reconnectTick }),
        [submittedSearch, tab, filters, employeeId, reconnectTick],
    );
    const searchScopeRef = useRef(searchScope);
    useEffect(() => {
        searchScopeRef.current = searchScope;
    }, [searchScope]);
    const searchResults = storedSearchResults?.scope === searchScope ? storedSearchResults : null;

    if (page === 'BROADCASTS') register({ searchEnabled: true, orderToggle: true, hint: 'Search broadcasts…' });

    onSearch((q) => setSubmittedSearch(q.trim() ? { query: q.trim() } : null));

    useEffect(() => {
        if (!submittedSearch || page !== 'BROADCASTS') {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            return;
        }
        let cancelled = false;
        const revision = liveRevision.current;
        BroadcastService.searchBroadcasts({ q: submittedSearch.query, page: 1, tab: API_TAB_KEY[tab], ...filters })
            .then((result) => {
                if (cancelled) return;
                setSearchResults({
                    scope: searchScope,
                    broadcasts: reconcileIncoming(result.broadcasts, revision, false),
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                });
            })
            .catch((error) => {
                if (!cancelled) enqueue({ message: failureMessage(error, 'Search request failed') });
            });
        return () => {
            cancelled = true;
        };
    }, [submittedSearch, tab, filters, page, searchScope, enqueue, reconcileIncoming]);

    useEffect(() => {
        if (!query.trim()) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            setSubmittedSearch(null);
        }
    }, [query]);

    useEffect(() => {
        fetchedRef.current = false;
    }, [reconnectTick, reloadTick]);

    useEffect(
        () =>
            operationQueue.onReconciliation(
                ({ endpoint, status }) => {
                    if (endpoint === ApiEndpoint.broadcast.withdraw && status === 204) return;
                    setReloadTick((tick) => tick + 1);
                },
                ({ endpoint }) => endpoint.startsWith('broadcast.'),
            ),
        [],
    );

    useEffect(() => {
        if (page !== 'BROADCASTS' || !employeeId) return;
        const filterChanged = activeFiltersRef.current !== null && activeFiltersRef.current.order !== filters.order;
        if (fetchedRef.current && !filterChanged) return;
        fetchedRef.current = true;
        const requested = { order: filters.order };
        activeFiltersRef.current = requested;
        const isCurrent = () => employeeIdRef.current === employeeId && activeFiltersRef.current === requested;
        const revision = liveRevision.current;
        BroadcastService.getList({ page: 1, ...requested })
            .then((result) => {
                if (!isCurrent()) return;
                const incoming = reconcileIncoming(result.broadcasts, revision, true);
                setBroadcasts((prev) => [
                    ...replaceByIdStable(prev, incoming, jsonEqual),
                    ...prev.filter((item) => pendingTempIdsRef.current.includes(item.id)),
                ]);
                setCurrentPage(result.pagination.current_page);
                setHasNextPage(result.pagination.has_next);
            })
            .catch((error) => {
                if (!isCurrent()) return;
                fetchedRef.current = false;
                enqueue({ message: failureMessage(error, 'Failed to load broadcasts') });
            });
    }, [page, employeeId, filters, enqueue, reconnectTick, reloadTick, reconcileIncoming, setBroadcasts]);

    const handleReachedEnd = useCallback(async () => {
        if (!hasNextPage) return;
        const requested = activeFiltersRef.current;
        if (!requested || requested.order !== filters.order) return;
        const revision = liveRevision.current;
        try {
            const result = await BroadcastService.getList({
                page: currentPage + 1,
                order: filters.order,
            });
            if (activeFiltersRef.current !== requested) return;
            const incoming = reconcileIncoming(result.broadcasts, revision, true);
            applyPageResult(setBroadcasts, setCurrentPage, setHasNextPage, incoming, result.pagination, 'bootstrap');
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more broadcasts') });
        }
    }, [hasNextPage, currentPage, filters, enqueue, reconcileIncoming, setBroadcasts]);

    const applyBroadcastUpdate = (broadcast: BroadcastItemData) => {
        rememberChange(broadcast.id, broadcast);
        setBroadcasts((prev) => mergeById(prev, [broadcast]));
        setSearchResults((prev) =>
            prev ? { ...prev, broadcasts: prev.broadcasts.filter(({ id }) => id !== broadcast.id) } : prev,
        );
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
            'broadcasts:withdraw': ({ id }) => {
                rememberChange(id, null);
                setBroadcasts((prev) => prev.filter((b) => b.id !== id));
                setSearchResults((prev) =>
                    prev ? { ...prev, broadcasts: prev.broadcasts.filter((b) => b.id !== id) } : prev,
                );
            },
            'broadcasts:send': ({ broadcast }) => applyBroadcastUpdate(broadcast),
            'broadcasts:discontinue': ({ broadcast }) => applyBroadcastUpdate(broadcast),
        },
        [],
    );

    const handleSearchLoadMore = useCallback(async () => {
        if (!searchResults?.hasNext) return;
        const tabStr = API_TAB_KEY[tab];
        const ownerId = employeeIdRef.current;
        const scope = searchScopeRef.current;
        const revision = liveRevision.current;
        const result = await BroadcastService.searchBroadcasts({
            q: searchQuery,
            page: searchResults.page + 1,
            tab: tabStr,
            order: filters.order,
        });
        if (employeeIdRef.current !== ownerId || searchScopeRef.current !== scope) return;
        setSearchResults((prev) =>
            prev?.scope === scope
                ? {
                      scope,
                      broadcasts: mergeById(prev.broadcasts, reconcileIncoming(result.broadcasts, revision, false)),
                      page: result.pagination.current_page,
                      hasNext: result.pagination.has_next,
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
    const tabBroadcasts = useMemo(() => {
        if (!searchQuery) return listedBroadcasts;
        const keywords = searchKeywords(searchQuery);
        return orderBroadcasts(
            mergeById(
                searchResults?.broadcasts ?? [],
                listedBroadcasts.filter((item) => matchesBroadcast(item, keywords, getEmployeeById)),
            ).filter((item) => item.broadcast.is_scheduled === (tab === 'SCHEDULED')),
            filters,
        );
    }, [searchResults, listedBroadcasts, searchQuery, getEmployeeById, tab, filters]);
    const tabHasNext = searchQuery ? (searchResults?.hasNext ?? false) : hasNextPage;

    useEffect(() => {
        if (page === 'BROADCASTS' && !searchQuery && tabBroadcasts.length === 0 && hasNextPage) void handleReachedEnd();
    }, [page, searchQuery, tabBroadcasts.length, hasNextPage, handleReachedEnd]);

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

    const handleSend = (payload: BroadcastDialogPayload) => {
        const tempId = `temp_${Date.now()}`;
        const optimistic = buildOptimisticBroadcast(tempId, payload);

        setBroadcasts((prev) => (filters.order === 'NEWEST' ? [optimistic, ...prev] : [...prev, optimistic]));
        pendingAdd.add(tempId);
        pendingTempIdsRef.current.push(tempId);
        setDialogOpen(false);
        setComposeData(null);

        enqueue({
            message: 'Broadcast will be scheduled',
            undo: true,
            onCommit: () => {
                const scheduleAt = payload.scheduled_at
                    ? dayjs.tz(`${payload.scheduled_at.date}` + `T${payload.scheduled_at.time}:00`).toISOString()
                    : undefined;
                return BroadcastService.create({
                    recipients: payload.recipients.map((r) => r.id),
                    message: payload.content,
                    cc_family: payload.cc_family,
                    scheduled_at: scheduleAt,
                    frequency: payload.frequency,
                }).then(
                    (created) => {
                        pendingAdd.remove(tempId);
                        pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => id !== tempId);
                        setBroadcasts((prev) => {
                            if (prev.some((b) => b.id === created.id)) return prev.filter((b) => b.id !== tempId);
                            if (prev.some((b) => b.id === tempId))
                                return prev.map((b) => (b.id === tempId ? created : b));
                            return [...prev, created];
                        });
                    },
                    (err) => {
                        pendingAdd.remove(tempId);
                        pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => id !== tempId);
                        setBroadcasts((prev) => prev.filter((b) => b.id !== tempId));
                        composeServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create broadcast'),
                            immediate: true,
                        });
                        throw err;
                    },
                );
            },
            onUndo: () => {
                pendingTempIdsRef.current = pendingTempIdsRef.current.filter((id) => id !== tempId);
                setBroadcasts((prev) => prev.filter((b) => b.id !== tempId));
                pendingAdd.remove(tempId);
            },
            restore: () => {
                setDialogBroadcastId(null);
                setComposeData(payload);
                setDialogMode('compose');
                composeServerErrors.restore();
                setDialogOpen(true);
            },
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
        const putBack = (index: number) => (list: BroadcastItemData[]) =>
            list.some((b) => b.id === id) ? list : [...list.slice(0, index), target, ...list.slice(index)];
        const restore = () => {
            if (listIndex !== -1) setBroadcasts(putBack(listIndex));
            if (searchIndex !== -1 && searchScopeRef.current === searchScope)
                setSearchResults((prev) =>
                    prev ? { ...prev, broadcasts: putBack(searchIndex)(prev.broadcasts) } : prev,
                );
        };

        updateEverywhere((list) => (list.some((b) => b.id === id) ? list.filter((b) => b.id !== id) : list));

        enqueue({
            message: 'Broadcast will be withdrawn',
            undo: true,
            onCommit: () =>
                BroadcastService.withdraw(id).then(
                    () => undefined,
                    (err) => {
                        restore();
                        enqueue({
                            message: failureMessage(err, 'Failed to withdraw broadcast'),
                            immediate: true,
                        });
                    },
                ),
            onUndo: restore,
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
        const clearFrequency = (b: BroadcastItemData) => {
            if (b.id !== id) return b;
            const { frequency: _dropped, ...rest } = b.broadcast;
            return { ...b, broadcast: rest };
        };
        const restoreFrequency = (b: BroadcastItemData) =>
            b.id === id ? { ...b, broadcast: { ...b.broadcast, frequency: previousFrequency } } : b;

        updateEverywhere((list) => list.map(clearFrequency));
        pendingChange.add(id);

        enqueue({
            message: 'Broadcast will be discontinued',
            undo: true,
            onCommit: () =>
                BroadcastService.discontinue(id)
                    .then(
                        () => undefined,
                        (err) => {
                            updateEverywhere((list) => list.map(restoreFrequency));
                            enqueue({
                                message: failureMessage(err, 'Failed to discontinue broadcast'),
                                immediate: true,
                            });
                        },
                    )
                    .finally(() => pendingChange.remove(id)),
            onUndo: () => {
                updateEverywhere((list) => list.map(restoreFrequency));
                pendingChange.remove(id);
            },
        });
    };

    const handlePreview = async (id: string): Promise<void> => {
        const target = findBroadcast(id);
        if (!target) return Promise.resolve();
        setViewRecord({
            message: target.broadcast.message,
            recipients: target.broadcast.recipient_ids.map((id) => getEmployeeById(id)?.name ?? ''),
            cc_family: target.broadcast.cc_family,
            scheduled_at: target.broadcast.scheduled_at,
            executed_at: target.broadcast.executed_at,
            is_scheduled: target.broadcast.is_scheduled,
            frequency: target.broadcast.frequency,
        });
        setDialogBroadcastId(id);
        setDialogMode('view');
        setDialogOpen(true);
    };

    const handleResend = (id: string) => {
        const target = findBroadcast(id);
        if (!target) return;
        const resolvedRecipients = target.broadcast.recipient_ids
            .map((id) => getEmployeeById(id))
            .filter((e): e is Employee => e !== undefined);
        setComposeData({
            recipients: resolvedRecipients,
            cc_family: target.broadcast.cc_family,
            content: target.broadcast.message,
            scheduled_at: undefined,
        });
        setDialogBroadcastId(id);
        setDialogMode('compose');
        setDialogOpen(true);
        composeServerErrors.clear();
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
        dialogOpen,
        setDialogOpen,
        dialogMode,
        setDialogMode,
        dialogBroadcastId,
        setDialogBroadcastId,
        viewRecord,
        setViewRecord,
        composeData,
        setComposeData,
        composeServerErrors: composeServerErrors.serverErrors,
        clearComposeServerErrors: composeServerErrors.clear,
        pendingAddIds: lockedIds,
        handleSend,
        handleWithdraw,
        handleDiscontinue,
        handlePreview,
        handleResend,
        handleReachedEnd: searchQuery ? handleSearchLoadMore : handleReachedEnd,
    };
}
