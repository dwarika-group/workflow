import { useState, useMemo, useEffect, useRef, useCallback, startTransition } from 'react';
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
import { applyPageResult, jsonEqual, replaceByIdStable } from 'utils/pagination';
import {
    getCachedBroadcasts,
    cacheBroadcasts,
    cacheBroadcast,
    removeCachedBroadcast,
    reconcileCachedBroadcasts,
} from './BroadcastLayout.cache';
import type { Employee } from 'providers/EmployeeProvider';
import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type {
    BroadcastDialogPayload,
    BroadcastViewRecord,
} from 'features/broadcasts/dialog/Main/BroadcastDialog.types';
import { BroadcastService } from 'features/broadcasts/service/BroadcastService';
import { useContentDialogServerErrors } from 'components';
import { readTabId } from 'utils/tabs';
import { TABS, API_TAB_KEY } from './BroadcastLayout.model';
import type { DialogMode, SearchState } from './BroadcastLayout.types';
import { failureMessage } from 'services/apiClient';

export function useBroadcastLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('BROADCASTS');
    const { query, filters, register, onSearch } = appBar.search;
    const { page } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('BROADCASTS');
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const { getEmployeeById } = useEmployeeContext();

    const [broadcasts, setBroadcasts] = useState<BroadcastItemData[]>([]);
    const [currentPage, setCurrentPage] = useState(1);
    const [hasNextPage, setHasNextPage] = useState(false);
    const pendingAdd = useIdSet();
    const pendingChange = useIdSet();
    const employeeIdRef = useRef(employeeId);
    const hasFreshDataRef = useRef(false);

    const [dialogOpen, setDialogOpen] = useState(false);
    const [dialogMode, setDialogMode] = useState<DialogMode>('compose');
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
    const activeFiltersRef = useRef<{ order: string; year: number } | null>(null);
    const pendingTempIdsRef = useRef<string[]>([]);
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);
    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);

    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedBroadcasts(employeeId).then((cached) => {
            if (cancelled || hasFreshDataRef.current || cached.length === 0) return;
            startTransition(() => setBroadcasts(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    const [searchResults, setSearchResults] = useState<SearchState | null>(null);
    const [searchQuery, setSearchQuery] = useState('');

    if (page === 'BROADCASTS')
        register({ searchEnabled: true, filtersEnabled: true, filtersPersistent: true, hint: 'Search broadcasts…' });

    onSearch((q, f) => {
        const trimmed = q.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        const tabStr = API_TAB_KEY[tab];
        BroadcastService.searchBroadcasts({ q: trimmed, page: 1, tab: tabStr, order: f.order, year: f.year })
            .then((result) =>
                setSearchResults({ broadcasts: result.broadcasts, page: 1, hasNext: result.pagination.has_next }),
            )
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
    });

    useEffect(() => {
        if (!query.trim()) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSearchResults(null);
            setSearchQuery('');
        }
    }, [query]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = false;
    }, [reconnectTick]);

    useEffect(() => {
        if (page !== 'BROADCASTS') return;
        const isBootstrap = !fetchedRef.current;
        const filterChanged =
            activeFiltersRef.current !== null &&
            (activeFiltersRef.current.order !== filters.order || activeFiltersRef.current.year !== filters.year);
        if (fetchedRef.current && !filterChanged) return;
        fetchedRef.current = true;
        activeFiltersRef.current = { order: filters.order, year: filters.year };
        BroadcastService.getList({ page: 1, order: filters.order, year: filters.year })
            .then((result) => {
                hasFreshDataRef.current = true;
                if (isBootstrap) {
                    startTransition(() =>
                        setBroadcasts((prev) => replaceByIdStable(prev, result.broadcasts, jsonEqual)),
                    );
                    if (employeeIdRef.current) void cacheBroadcasts(employeeIdRef.current, result.broadcasts);
                } else {
                    startTransition(() => setBroadcasts(result.broadcasts));
                    if (employeeIdRef.current) void reconcileCachedBroadcasts(employeeIdRef.current, result.broadcasts);
                }
                setCurrentPage(result.pagination.current_page);
                setHasNextPage(result.pagination.has_next);
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Failed to load broadcasts') }));
    }, [page, filters, enqueue, reconnectTick]);

    const handleReachedEnd = useCallback(async () => {
        if (!hasNextPage) return;
        try {
            const result = await BroadcastService.getList({
                page: currentPage + 1,
                order: filters.order,
                year: filters.year,
            });
            applyPageResult(
                setBroadcasts,
                setCurrentPage,
                setHasNextPage,
                result.broadcasts,
                result.pagination,
                'append',
            );
            if (employeeIdRef.current) void cacheBroadcasts(employeeIdRef.current, result.broadcasts);
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more broadcasts') });
        }
    }, [hasNextPage, currentPage, filters, enqueue]);

    const broadcastsRef = useRef(broadcasts);
    useEffect(() => {
        broadcastsRef.current = broadcasts;
    }, [broadcasts]);

    useSocketEvents(
        {
            'broadcasts:create': ({ broadcast }) => {
                if (!fetchedRef.current) return;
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
                    return filtersRef.current.order === 'NEWEST' ? [broadcast, ...prev] : [...prev, broadcast];
                });
                if (employeeIdRef.current)
                    void cacheBroadcast(employeeIdRef.current, broadcast as unknown as BroadcastItemData);
            },
            'broadcasts:withdraw': ({ id }) => {
                if (!fetchedRef.current) return;
                setBroadcasts((prev) => prev.filter((b) => b.id !== id));
                setSearchResults((prev) =>
                    prev ? { ...prev, broadcasts: prev.broadcasts.filter((b) => b.id !== id) } : prev,
                );
                if (employeeIdRef.current) void removeCachedBroadcast(employeeIdRef.current, id);
            },
            'broadcasts:send': ({ id, executed_at }) => {
                if (!fetchedRef.current) return;
                const applySent = (b: BroadcastItemData) => {
                    if (b.id !== id) return b;
                    const { scheduled_at: _dropped, ...rest } = b.broadcast;
                    return { ...b, broadcast: { ...rest, is_scheduled: false, executed_at } };
                };
                setBroadcasts((prev) => prev.map(applySent));
                setSearchResults((prev) => (prev ? { ...prev, broadcasts: prev.broadcasts.map(applySent) } : prev));
                const existing = broadcastsRef.current.find((b) => b.id === id);
                if (existing && employeeIdRef.current) void cacheBroadcast(employeeIdRef.current, applySent(existing));
            },
            'broadcasts:discontinue': ({ id }) => {
                if (!fetchedRef.current) return;
                const applyDiscontinued = (b: BroadcastItemData) => {
                    if (b.id !== id) return b;
                    const { frequency: _dropped, ...rest } = b.broadcast;
                    return { ...b, broadcast: rest };
                };
                setBroadcasts((prev) => prev.map(applyDiscontinued));
                setSearchResults((prev) =>
                    prev ? { ...prev, broadcasts: prev.broadcasts.map(applyDiscontinued) } : prev,
                );
                const existing = broadcastsRef.current.find((b) => b.id === id);
                if (existing && employeeIdRef.current)
                    void cacheBroadcast(employeeIdRef.current, applyDiscontinued(existing));
            },
        },
        [],
    );

    const handleSearchLoadMore = useCallback(async () => {
        if (!searchResults?.hasNext) return;
        const tabStr = API_TAB_KEY[tab];
        const result = await BroadcastService.searchBroadcasts({
            q: searchQuery,
            page: searchResults.page + 1,
            tab: tabStr,
            order: filters.order,
            year: filters.year,
        });
        setSearchResults((prev) =>
            prev
                ? {
                      broadcasts: [...prev.broadcasts, ...result.broadcasts],
                      page: result.pagination.current_page,
                      hasNext: result.pagination.has_next,
                  }
                : null,
        );
    }, [searchResults, searchQuery, tab, filters]);

    const scheduledBroadcasts = useMemo(() => broadcasts.filter((b) => b.broadcast.is_scheduled), [broadcasts]);
    const sentBroadcasts = useMemo(() => broadcasts.filter((b) => !b.broadcast.is_scheduled), [broadcasts]);
    const tabBroadcasts =
        searchResults !== null ? searchResults.broadcasts : tab === 'SCHEDULED' ? scheduledBroadcasts : sentBroadcasts;
    const tabHasNext = searchResults !== null ? searchResults.hasNext : hasNextPage;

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
                if (!payload.scheduled_at) {
                    setBroadcasts((prev) =>
                        prev.map((b) =>
                            b.id === tempId ? { ...b, broadcast: { ...b.broadcast, is_scheduled: false } } : b,
                        ),
                    );
                }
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
                            return filtersRef.current.order === 'NEWEST' ? [created, ...prev] : [...prev, created];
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
        const putBack = (index: number) => (list: BroadcastItemData[]) =>
            list.some((b) => b.id === id) ? list : [...list.slice(0, index), target, ...list.slice(index)];
        const restore = () => {
            if (listIndex !== -1) setBroadcasts(putBack(listIndex));
            if (searchIndex !== -1)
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
                    () => {
                        if (employeeIdRef.current) void removeCachedBroadcast(employeeIdRef.current, id);
                    },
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
            message: 'Broadcast repeat will be discontinued',
            undo: true,
            onCommit: () =>
                BroadcastService.discontinue(id)
                    .then(
                        () => {
                            if (employeeIdRef.current)
                                void cacheBroadcast(employeeIdRef.current, clearFrequency(target));
                        },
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

    const handlePreview = (id: string): Promise<void> => {
        const target = broadcasts.find((b) => b.id === id);
        if (!target) return Promise.resolve();
        return new Promise<void>((r) => setTimeout(r, 1000)).then(() => {
            setViewRecord({
                message: target.broadcast.message,
                recipients: target.broadcast.recipient_ids.map((id) => getEmployeeById(id)?.name ?? ''),
                cc_family: target.broadcast.cc_family,
                scheduled_at: target.broadcast.scheduled_at,
                executed_at: target.broadcast.executed_at,
                is_scheduled: target.broadcast.is_scheduled,
                frequency: target.broadcast.frequency,
            });
            setDialogMode('view');
            setDialogOpen(true);
        });
    };

    const handleResend = (id: string) => {
        const target = broadcasts.find((b) => b.id === id);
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
        handleReachedEnd: searchResults !== null ? handleSearchLoadMore : handleReachedEnd,
    };
}
