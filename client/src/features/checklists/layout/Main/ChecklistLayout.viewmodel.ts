import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { RefObject } from 'react';
import dayjs, { searchDateTokens } from 'utils/dayjs';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useHasWriteAccess, useModuleMode } from 'providers/AuthProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { useContentDialogServerErrors } from 'components';
import { applyPageResult, jsonEqual, replaceByIdStable } from 'utils/pagination';
import {
    getCachedChecklist,
    cacheChecklistItems,
    cacheChecklistItem,
    removeCachedChecklistItem,
    removeCachedChecklistItems,
    reconcileCachedChecklist,
} from './ChecklistLayout.cache';
import type { MenuActionPayload } from 'features/checklists/record/Main';
import type {
    UnplannedTaskData,
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import type { TaskData } from 'features/checklists/dialog/Main/ChecklistDialog.types';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type { CreateTaskPayload } from 'features/checklists/service/ChecklistService';
import { useChecklistTabs } from './useChecklistTabs';
import { socket } from 'services/socketClient';
import type { SocketTask } from 'services/socketClient';
import {
    completeSearchedTask,
    findSearchedTask,
    matchesChecklistYear,
    restoreById,
    restoreSearchedTask,
    orderChecklistTasks,
} from './ChecklistLayout.model';
import type { ChecklistTaskSnapshot } from './ChecklistLayout.model';
import { useChecklistSearch } from './useChecklistSearch';
import { failureMessage } from 'services/apiClient';

const toLocalDateStr = (d: Parameters<typeof dayjs>[0]): string => dayjs(d).format('YYYY-MM-DD');

export function useChecklistLayoutViewModel() {
    const { user } = useAuthContext();
    const { getEmployeeById } = useEmployeeContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('CHECKLISTS');
    const { query, filters, register, setHintText, onSearch } = appBar.search;
    const listFilters = useMemo(() => ({ order: filters.order, year: filters.year }), [filters.order, filters.year]);
    const listFiltersRef = useRef(listFilters);
    useEffect(() => {
        listFiltersRef.current = listFilters;
    }, [listFilters]);
    const { page } = useNavigationContext();
    const canWrite = useHasWriteAccess('CHECKLISTS');
    const mode = useModuleMode('CHECKLISTS');
    const {
        tab: activeTab,
        setTab,
        visibleTabs,
        activeTabConfig,
    } = useChecklistTabs({
        canWrite: mode.canWrite,
        writeLocked: mode.writeLocked,
        page,
        register,
        setHintText,
    });

    const [unplanned, setUnplanned] = useState<UnplannedTaskData[]>([]);
    const [unplannedPage, setUnplannedPage] = useState(1);
    const [unplannedHasNext, setUnplannedHasNext] = useState(false);

    const [delegated, setDelegated] = useState<DelegatedTaskData[]>([]);
    const [delegatedPage, setDelegatedPage] = useState(1);
    const [delegatedHasNext, setDelegatedHasNext] = useState(false);

    const [repeating, setRepeating] = useState<RepeatingTaskData[]>([]);
    const [repeatingPage, setRepeatingPage] = useState(1);
    const [repeatingHasNext, setRepeatingHasNext] = useState(false);

    const employeeId = user?.id ?? null;
    const { searchResults, setSearchResults, handleSearchLoadMore, refreshAssignedTask, getSearchTerm } =
        useChecklistSearch({
            page,
            filters,
            query,
            onSearch,
            enqueue,
            activeTabKind: activeTabConfig.kind,
            canWrite,
            employeeId,
        });
    const searchResultsRef = useRef(searchResults);
    useEffect(() => {
        searchResultsRef.current = searchResults;
    }, [searchResults]);

    const disabled = useIdSet();
    const pendingAdd = useIdSet();
    const [dialogOpen, setDialogOpen] = useState(false);
    const dialogServerErrors = useContentDialogServerErrors();
    const [dialogInitialData, setDialogInitialData] = useState<TaskData | null>(null);
    const [blueprintOpen, setBlueprintOpen] = useState(false);

    const fetchedRef = useRef({ unplanned: false, delegated: false, repeating: false });
    const loadedListFiltersRef = useRef<Partial<Record<'unplanned' | 'delegated' | 'repeating', typeof listFilters>>>(
        {},
    );
    const pendingTempUnplannedRef = useRef<string[]>([]);
    const pendingTempDelegatedRef = useRef<string[]>([]);
    const pendingTempRepeatingRef = useRef<string[]>([]);
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const employeeIdRef = useRef(employeeId);
    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

    const hasFreshUnplannedRef = useRef(false);
    const hasFreshDelegatedRef = useRef(false);
    const hasFreshRepeatingRef = useRef(false);

    const unplannedRef = useRef(unplanned);
    useEffect(() => {
        unplannedRef.current = unplanned;
    }, [unplanned]);
    const delegatedRef = useRef(delegated);
    useEffect(() => {
        delegatedRef.current = delegated;
    }, [delegated]);
    const repeatingRef = useRef(repeating);
    useEffect(() => {
        repeatingRef.current = repeating;
    }, [repeating]);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedChecklist<UnplannedTaskData>(employeeId, 'unplanned').then((cached) => {
            if (cancelled || hasFreshUnplannedRef.current || cached.length === 0) return;
            startTransition(() => setUnplanned(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedChecklist<DelegatedTaskData>(employeeId, 'delegated').then((cached) => {
            if (cancelled || hasFreshDelegatedRef.current || cached.length === 0) return;
            startTransition(() => setDelegated(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedChecklist<RepeatingTaskData>(employeeId, 'repeating').then((cached) => {
            if (cancelled || hasFreshRepeatingRef.current || cached.length === 0) return;
            startTransition(() => setRepeating(cached));
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    const disable = disabled.add;
    const enable = disabled.remove;
    const addPending = pendingAdd.addMany;
    const removePending = pendingAdd.removeMany;

    const loadUnplanned = useCallback(async (p: number, append: boolean) => {
        const requestedFilters = listFiltersRef.current;
        if (append && loadedListFiltersRef.current.unplanned !== requestedFilters) return;
        const result = await ChecklistService.getUnplanned(p, requestedFilters);
        if (listFiltersRef.current !== requestedFilters) return;
        if (append) {
            applyPageResult(
                setUnplanned,
                setUnplannedPage,
                setUnplannedHasNext,
                result.tasks,
                result.pagination,
                'bootstrap',
            );
        } else {
            loadedListFiltersRef.current.unplanned = requestedFilters;
            hasFreshUnplannedRef.current = true;
            startTransition(() => {
                setUnplanned((prev) => [
                    ...replaceByIdStable(prev, result.tasks, jsonEqual),
                    ...prev.filter((task) => pendingTempUnplannedRef.current.includes(task.id)),
                ]);
                setUnplannedPage(result.pagination.current_page);
                setUnplannedHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append || result.pagination.has_next) {
                void cacheChecklistItems(employeeIdRef.current, 'unplanned', result.tasks);
            } else {
                void reconcileCachedChecklist(employeeIdRef.current, 'unplanned', result.tasks, requestedFilters.year);
            }
        }
    }, []);

    const loadDelegated = useCallback(async (p: number, append: boolean) => {
        const requestedFilters = listFiltersRef.current;
        if (append && loadedListFiltersRef.current.delegated !== requestedFilters) return;
        const result = await ChecklistService.getDelegated(p, requestedFilters);
        if (listFiltersRef.current !== requestedFilters) return;
        if (append) {
            applyPageResult(
                setDelegated,
                setDelegatedPage,
                setDelegatedHasNext,
                result.tasks,
                result.pagination,
                'bootstrap',
            );
        } else {
            loadedListFiltersRef.current.delegated = requestedFilters;
            hasFreshDelegatedRef.current = true;
            startTransition(() => {
                setDelegated((prev) => [
                    ...replaceByIdStable(prev, result.tasks, jsonEqual),
                    ...prev.filter((task) => pendingTempDelegatedRef.current.includes(task.id)),
                ]);
                setDelegatedPage(result.pagination.current_page);
                setDelegatedHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append || result.pagination.has_next) {
                void cacheChecklistItems(employeeIdRef.current, 'delegated', result.tasks);
            } else {
                void reconcileCachedChecklist(employeeIdRef.current, 'delegated', result.tasks, requestedFilters.year);
            }
        }
    }, []);

    const loadRepeating = useCallback(async (p: number, append: boolean) => {
        const requestedFilters = listFiltersRef.current;
        if (append && loadedListFiltersRef.current.repeating !== requestedFilters) return;
        const result = await ChecklistService.getRepeating(p, requestedFilters);
        if (listFiltersRef.current !== requestedFilters) return;
        if (append) {
            applyPageResult(
                setRepeating,
                setRepeatingPage,
                setRepeatingHasNext,
                result.tasks,
                result.pagination,
                'bootstrap',
            );
        } else {
            loadedListFiltersRef.current.repeating = requestedFilters;
            hasFreshRepeatingRef.current = true;
            startTransition(() => {
                setRepeating((prev) => [
                    ...replaceByIdStable(prev, result.tasks, jsonEqual),
                    ...prev.filter((task) => pendingTempRepeatingRef.current.includes(task.id)),
                ]);
                setRepeatingPage(result.pagination.current_page);
                setRepeatingHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append || result.pagination.has_next) {
                void cacheChecklistItems(employeeIdRef.current, 'repeating', result.tasks);
            } else {
                void reconcileCachedChecklist(employeeIdRef.current, 'repeating', result.tasks, requestedFilters.year);
            }
        }
    }, []);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = { unplanned: false, delegated: false, repeating: false };
    }, [reconnectTick, listFilters]);

    useEffect(() => {
        if (page !== 'CHECKLISTS' || !user) return;
        const ref = fetchedRef.current;
        const tasks: Promise<void>[] = [];
        if (!ref.unplanned) {
            ref.unplanned = true;
            tasks.push(
                loadUnplanned(1, false).catch((e) => {
                    ref.unplanned = false;
                    throw e;
                }),
            );
        }
        if (canWrite && !ref.delegated) {
            ref.delegated = true;
            tasks.push(
                loadDelegated(1, false).catch((e) => {
                    ref.delegated = false;
                    throw e;
                }),
            );
        }
        if (!ref.repeating) {
            ref.repeating = true;
            tasks.push(
                loadRepeating(1, false).catch((e) => {
                    ref.repeating = false;
                    throw e;
                }),
            );
        }
        Promise.all(tasks).catch((error) => enqueue({ message: failureMessage(error, 'Failed to load tasks') }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, user?.id, canWrite, reconnectTick, listFilters, enqueue, loadUnplanned, loadDelegated, loadRepeating]);

    useSocketEvents(
        {
            'checklists:create': ({ task }) => {
                if (task.completed_at && task.verified_at) return;
                const me = userRef.current?.id;
                const isDoer = task.doer_id === me;
                const isAssigner = task.assigner_id === me;
                const kind = task.repeating_id
                    ? isDoer
                        ? 'repeating'
                        : null
                    : isDoer
                      ? 'unplanned'
                      : isAssigner
                        ? 'delegated'
                        : null;
                if (kind) {
                    void refreshAssignedTask(kind, task.id).catch((error) =>
                        enqueue({ message: failureMessage(error, 'Failed to update checklist search') }),
                    );
                }
                if (
                    !fetchedRef.current.unplanned &&
                    !fetchedRef.current.delegated &&
                    !fetchedRef.current.repeating &&
                    !searchResultsRef.current
                )
                    return;
                const isTempOf =
                    (pending: RefObject<string[]>) => (t: { id: string; name: string; priority: string }) =>
                        pending.current.includes(t.id) && t.name === task.name && t.priority === task.priority;

                if (task.repeating_id) {
                    if (!fetchedRef.current.repeating || !isDoer) return;
                    const repeatingTask: RepeatingTaskData = {
                        kind: 'repeating',
                        id: task.id,
                        repeating_id: task.repeating_id,
                        name: task.name,
                        priority: task.priority,
                        planned_at: task.planned_at,
                        completed_at: task.completed_at ?? null,
                        verified_at: task.verified_at ?? null,
                        frequency: (task.frequency ?? 'DAILY') as RepeatingTaskData['frequency'],
                    };
                    setRepeating((prev) => {
                        if (prev.some((t) => t.id === task.id)) return prev;
                        const temp = prev.find(
                            (item) =>
                                isTempOf(pendingTempRepeatingRef)(item) &&
                                item.planned_at.slice(0, 10) === task.planned_at.slice(0, 10) &&
                                item.frequency === repeatingTask.frequency,
                        );
                        if (!temp) return [repeatingTask, ...prev];
                        if (employeeIdRef.current)
                            void removeCachedChecklistItem(employeeIdRef.current, 'repeating', temp.id);
                        return prev.map((t) => (t.id === temp.id ? repeatingTask : t));
                    });
                    if (employeeIdRef.current)
                        void cacheChecklistItem(employeeIdRef.current, 'repeating', repeatingTask);
                    return;
                }

                if (isDoer) {
                    const unplannedTask: UnplannedTaskData = {
                        kind: 'unplanned',
                        id: task.id,
                        name: task.name,
                        priority: task.priority,
                        planned_at: task.planned_at,
                        completed_at: task.completed_at ?? null,
                        verified_at: task.verified_at ?? null,
                        assigner_id: task.assigner_id!,
                    };
                    setUnplanned((prev) => {
                        if (prev.some((t) => t.id === task.id)) return prev;
                        const temp = prev.find(isTempOf(pendingTempUnplannedRef));
                        if (!temp) return [unplannedTask, ...prev];
                        if (employeeIdRef.current)
                            void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', temp.id);
                        return prev.map((t) => (t.id === temp.id ? unplannedTask : t));
                    });
                    if (employeeIdRef.current)
                        void cacheChecklistItem(employeeIdRef.current, 'unplanned', unplannedTask);

                    if (isAssigner) {
                        setDelegated((prev) => {
                            const temp = prev.find((t) => isTempOf(pendingTempDelegatedRef)(t) && t.doer_id === me);
                            if (!temp) return prev;
                            if (employeeIdRef.current)
                                void removeCachedChecklistItem(employeeIdRef.current, 'delegated', temp.id);
                            return prev.filter((t) => t.id !== temp.id);
                        });
                    }
                }

                if (isAssigner && !isDoer) {
                    const delegatedTask: DelegatedTaskData = {
                        kind: 'delegated',
                        id: task.id,
                        name: task.name,
                        priority: task.priority,
                        planned_at: task.planned_at,
                        completed_at: task.completed_at ?? null,
                        verified_at: task.verified_at ?? null,
                        doer_id: task.doer_id!,
                    };
                    setDelegated((prev) => {
                        if (prev.some((t) => t.id === task.id)) return prev;
                        const temp = prev.find(
                            (t) => isTempOf(pendingTempDelegatedRef)(t) && t.doer_id === task.doer_id,
                        );
                        if (!temp) return [delegatedTask, ...prev];
                        if (employeeIdRef.current)
                            void removeCachedChecklistItem(employeeIdRef.current, 'delegated', temp.id);
                        return prev.map((t) => (t.id === temp.id ? delegatedTask : t));
                    });
                    if (employeeIdRef.current)
                        void cacheChecklistItem(employeeIdRef.current, 'delegated', delegatedTask);
                }
            },

            'checklists:complete': ({ id, isSelf }) => {
                if (
                    !fetchedRef.current.unplanned &&
                    !fetchedRef.current.delegated &&
                    !fetchedRef.current.repeating &&
                    !searchResultsRef.current
                )
                    return;
                const now = new Date().toISOString();
                if (isSelf) {
                    setUnplanned((prev) => prev.filter((t) => t.id !== id));
                    if (employeeIdRef.current) void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', id);
                } else {
                    setUnplanned((prev) => prev.map((t) => (t.id === id ? { ...t, completed_at: now } : t)));
                    const existing = unplannedRef.current.find((t) => t.id === id);
                    if (existing && employeeIdRef.current)
                        void cacheChecklistItem(employeeIdRef.current, 'unplanned', { ...existing, completed_at: now });
                }
                setDelegated((prev) => prev.map((t) => (t.id === id ? { ...t, completed_at: now } : t)));
                const existingDelegated = delegatedRef.current.find((t) => t.id === id);
                if (existingDelegated && employeeIdRef.current)
                    void cacheChecklistItem(employeeIdRef.current, 'delegated', {
                        ...existingDelegated,
                        completed_at: now,
                    });
                setRepeating((prev) => prev.filter((t) => t.id !== id));
                if (employeeIdRef.current) void removeCachedChecklistItem(employeeIdRef.current, 'repeating', id);
                setSearchResults((prev) => (prev ? completeSearchedTask(prev, id, now, isSelf === true) : prev));
            },

            'checklists:verify': ({ id }) => {
                if (!fetchedRef.current.unplanned && !fetchedRef.current.delegated) return;
                const now = new Date().toISOString();
                setUnplanned((prev) => prev.filter((t) => t.id !== id));
                setDelegated((prev) => prev.filter((t) => t.id !== id));
                if (employeeIdRef.current) {
                    void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', id);
                    void removeCachedChecklistItem(employeeIdRef.current, 'delegated', id);
                }
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: {
                                  ...prev.unplanned,
                                  tasks: prev.unplanned.tasks.map((t) =>
                                      t.id === id ? { ...t, verified_at: now } : t,
                                  ),
                              },
                              delegated: {
                                  ...prev.delegated,
                                  tasks: prev.delegated.tasks.map((t) =>
                                      t.id === id ? { ...t, verified_at: now } : t,
                                  ),
                              },
                          },
                );
            },

            'checklists:postpone': ({ id, planned_at }) => {
                if (!fetchedRef.current.unplanned && !fetchedRef.current.delegated) return;
                setUnplanned((prev) => prev.map((t) => (t.id === id ? { ...t, planned_at } : t)));
                const existingUnplanned = unplannedRef.current.find((t) => t.id === id);
                if (existingUnplanned && employeeIdRef.current)
                    void cacheChecklistItem(employeeIdRef.current, 'unplanned', { ...existingUnplanned, planned_at });
                setDelegated((prev) => prev.map((t) => (t.id === id ? { ...t, planned_at } : t)));
                const existingDelegated = delegatedRef.current.find((t) => t.id === id);
                if (existingDelegated && employeeIdRef.current)
                    void cacheChecklistItem(employeeIdRef.current, 'delegated', { ...existingDelegated, planned_at });
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: {
                                  ...prev.unplanned,
                                  tasks: prev.unplanned.tasks.map((t) => (t.id === id ? { ...t, planned_at } : t)),
                              },
                              delegated: {
                                  ...prev.delegated,
                                  tasks: prev.delegated.tasks.map((t) => (t.id === id ? { ...t, planned_at } : t)),
                              },
                          },
                );
            },

            'checklists:withdraw': ({ id }) => {
                if (!fetchedRef.current.unplanned && !fetchedRef.current.delegated) return;
                setUnplanned((prev) => prev.filter((t) => t.id !== id));
                setDelegated((prev) => prev.filter((t) => t.id !== id));
                if (employeeIdRef.current) {
                    void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', id);
                    void removeCachedChecklistItem(employeeIdRef.current, 'delegated', id);
                }
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: { ...prev.unplanned, tasks: prev.unplanned.tasks.filter((t) => t.id !== id) },
                              delegated: { ...prev.delegated, tasks: prev.delegated.tasks.filter((t) => t.id !== id) },
                          },
                );
            },

            'checklists:discontinue': ({ id }) => {
                if (!fetchedRef.current.repeating) return;
                const removedIds = repeatingRef.current.filter((t) => t.repeating_id === id).map((t) => t.id);
                setRepeating((prev) => prev.filter((t) => t.repeating_id !== id));
                if (employeeIdRef.current && removedIds.length > 0)
                    void removeCachedChecklistItems(employeeIdRef.current, 'repeating', removedIds);
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              repeating: {
                                  ...prev.repeating,
                                  tasks: prev.repeating.tasks.filter(
                                      (t) => !(t.kind === 'repeating' && t.repeating_id === id),
                                  ),
                              },
                          },
                );
            },

            'checklists:revision': ({ task }) => {
                const me = userRef.current?.id;
                if (task.assigner_id === me && task.doer_id !== me) {
                    if (!fetchedRef.current.delegated) return;
                    setDelegated((prev) => prev.map((t) => (t.id === task.id ? { ...t, completed_at: null } : t)));
                    const existingDelegated = delegatedRef.current.find((t) => t.id === task.id);
                    if (existingDelegated && employeeIdRef.current)
                        void cacheChecklistItem(employeeIdRef.current, 'delegated', {
                            ...existingDelegated,
                            completed_at: null,
                        });
                    setSearchResults((prev) =>
                        !prev
                            ? null
                            : {
                                  ...prev,
                                  delegated: {
                                      ...prev.delegated,
                                      tasks: prev.delegated.tasks.map((t) =>
                                          t.id === task.id ? { ...t, completed_at: null } : t,
                                      ),
                                  },
                              },
                    );
                    return;
                }
                if (!fetchedRef.current.unplanned) return;
                const unplannedTask: UnplannedTaskData = {
                    kind: 'unplanned',
                    id: task.id,
                    name: task.name,
                    priority: task.priority,
                    planned_at: task.planned_at,
                    completed_at: null,
                    verified_at: null,
                    assigner_id: task.assigner_id!,
                };
                setUnplanned((prev) =>
                    prev.some((t) => t.id === task.id)
                        ? prev.map((t) => (t.id === task.id ? { ...t, completed_at: null } : t))
                        : [unplannedTask, ...prev],
                );
                if (employeeIdRef.current) {
                    const existing = unplannedRef.current.find((t) => t.id === task.id);
                    void cacheChecklistItem(
                        employeeIdRef.current,
                        'unplanned',
                        existing ? { ...existing, completed_at: null } : unplannedTask,
                    );
                }
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: {
                                  ...prev.unplanned,
                                  tasks: prev.unplanned.tasks.map((t) =>
                                      t.id === task.id ? { ...t, completed_at: null } : t,
                                  ),
                              },
                          },
                );
            },
        },
        [],
    );

    const handleLoadMoreUnplanned = useCallback(async () => {
        if (!unplannedHasNext) return;
        await loadUnplanned(unplannedPage + 1, true);
    }, [unplannedHasNext, unplannedPage, loadUnplanned]);

    const handleLoadMoreDelegated = useCallback(async () => {
        if (!delegatedHasNext) return;
        await loadDelegated(delegatedPage + 1, true);
    }, [delegatedHasNext, delegatedPage, loadDelegated]);

    const handleLoadMoreRepeating = useCallback(async () => {
        if (!repeatingHasNext) return;
        await loadRepeating(repeatingPage + 1, true);
    }, [repeatingHasNext, repeatingPage, loadRepeating]);

    const clearPendingTempIds = (kind: string, tempIds: string[]) => {
        if (kind === 'unplanned') {
            pendingTempUnplannedRef.current = pendingTempUnplannedRef.current.filter((id) => !tempIds.includes(id));
        } else if (kind === 'repeating') {
            pendingTempRepeatingRef.current = pendingTempRepeatingRef.current.filter((id) => !tempIds.includes(id));
        } else {
            pendingTempDelegatedRef.current = pendingTempDelegatedRef.current.filter((id) => !tempIds.includes(id));
        }
    };

    const handleConfirm = async (payload: TaskData) => {
        const tabKind = activeTabConfig.kind;

        const pairs = payload.tasks.flatMap((task) =>
            payload.doer.map((doer) => ({ name: task.text, priority: task.priority, doer })),
        );

        const plannedDate = payload.date ?? dayjs();
        const plannedAt = toLocalDateStr(plannedDate);
        const today = toLocalDateStr(dayjs());
        const reportedPastDate = plannedAt < today ? plannedAt : null;
        const requests: CreateTaskPayload[] = pairs.map((pair) => ({
            name: pair.name,
            priority: pair.priority,
            doer_id: pair.doer.id,
            planned_at: plannedAt,
            frequency: payload.frequency ?? undefined,
        }));
        let occurrences = pairs.map((pair, ruleIndex) => ({ ...pair, plannedAt, ruleIndex }));
        if (tabKind === 'repeating' && reportedPastDate) {
            try {
                const dates = await ChecklistService.previewBackfill(requests);
                occurrences = pairs.flatMap((pair, ruleIndex) =>
                    dates[ruleIndex].map((date) => ({ ...pair, plannedAt: date, ruleIndex })),
                );
                requests.forEach((request, index) => {
                    request.backfill_dates = dates[index];
                });
            } catch (error) {
                enqueue({ message: failureMessage(error, 'Failed to preview repeating tasks'), immediate: true });
                return;
            }
        }
        const tempIds = occurrences.map(() => `temp_${Date.now()}_${Math.random()}`);

        if (tabKind === 'unplanned' || tabKind === 'repeating') {
            if (tabKind === 'unplanned') {
                const optimisticItems: UnplannedTaskData[] = pairs.map((pair, i) => ({
                    kind: 'unplanned',
                    id: tempIds[i],
                    name: pair.name,
                    priority: pair.priority,
                    planned_at: toLocalDateStr(payload.date ?? new Date()),
                    completed_at: reportedPastDate,
                    verified_at: reportedPastDate,
                    assigner_id: user?.id ?? '',
                }));
                setUnplanned((prev) => [...optimisticItems, ...prev]);
                pendingTempUnplannedRef.current.push(...tempIds);
                if (employeeIdRef.current)
                    void cacheChecklistItems(employeeIdRef.current, 'unplanned', optimisticItems);
            } else {
                const ruleIds = requests.map(() => `temp_recurring_${Date.now()}_${Math.random()}`);
                const optimisticItems: RepeatingTaskData[] = occurrences.map((occurrence, i) => ({
                    kind: 'repeating',
                    id: tempIds[i],
                    repeating_id: ruleIds[occurrence.ruleIndex],
                    name: occurrence.name,
                    priority: occurrence.priority,
                    planned_at: occurrence.plannedAt,
                    completed_at: occurrence.plannedAt < today ? occurrence.plannedAt : null,
                    verified_at: occurrence.plannedAt < today ? occurrence.plannedAt : null,
                    frequency: payload.frequency ?? 'DAILY',
                }));
                setRepeating((prev) => [...optimisticItems, ...prev]);
                pendingTempRepeatingRef.current.push(...tempIds);
                if (employeeIdRef.current)
                    void cacheChecklistItems(employeeIdRef.current, 'repeating', optimisticItems);
            }
        } else {
            const optimisticItems: DelegatedTaskData[] = pairs.map((pair, i) => ({
                kind: 'delegated',
                id: tempIds[i],
                name: pair.name,
                priority: pair.priority,
                planned_at: toLocalDateStr(payload.date ?? new Date()),
                completed_at: reportedPastDate,
                verified_at: reportedPastDate,
                doer_id: pair.doer.id,
            }));
            setDelegated((prev) => [...optimisticItems, ...prev]);
            pendingTempDelegatedRef.current.push(...tempIds);
            if (employeeIdRef.current) void cacheChecklistItems(employeeIdRef.current, 'delegated', optimisticItems);
        }

        const removeTemps = () => {
            const keep = (task: TaskItemData) => !tempIds.includes(task.id);
            if (tabKind === 'unplanned') setUnplanned((prev) => prev.filter(keep));
            else if (tabKind === 'repeating') setRepeating((prev) => prev.filter(keep));
            else setDelegated((prev) => prev.filter(keep));
            if (employeeIdRef.current) void removeCachedChecklistItems(employeeIdRef.current, tabKind, tempIds);
            clearPendingTempIds(tabKind, tempIds);
        };

        addPending(tempIds);
        setDialogOpen(false);
        setDialogInitialData(null);

        enqueue({
            message: `${occurrences.length > 1 || pairs.length > 1 ? 'Tasks' : 'Task'} will be created`,
            undo: true,
            onCommit: () => {
                return ChecklistService.create(requests)
                    .then(() => {
                        if (reportedPastDate) removeTemps();
                        if (tabKind === 'repeating') void loadRepeating(1, false);
                    })
                    .catch((err) => {
                        removeTemps();
                        dialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create tasks'),
                            immediate: true,
                        });
                        throw err;
                    })
                    .finally(() => removePending(tempIds));
            },
            onUndo: () => {
                removePending(tempIds);
                removeTemps();
            },
            restore: () => {
                setDialogInitialData(payload);
                dialogServerErrors.restore();
                setDialogOpen(true);
            },
        });
    };

    const snapshotTask = useCallback(
        (id: string): ChecklistTaskSnapshot => ({
            unplanned: unplannedRef.current.find((t) => t.id === id),
            delegated: delegatedRef.current.find((t) => t.id === id),
            repeating: repeatingRef.current.find((t) => t.id === id),
            searchTerm: getSearchTerm(),
            searched: searchResultsRef.current ? findSearchedTask(searchResultsRef.current, id) : {},
        }),
        [getSearchTerm],
    );

    const restoreTasks = useCallback(
        (snapshots: ChecklistTaskSnapshot[]) => {
            setUnplanned((prev) => snapshots.reduce((list, { unplanned: task }) => restoreById(list, task), prev));
            setDelegated((prev) => snapshots.reduce((list, { delegated: task }) => restoreById(list, task), prev));
            setRepeating((prev) => snapshots.reduce((list, { repeating: task }) => restoreById(list, task), prev));
            const term = getSearchTerm();
            setSearchResults((prev) =>
                prev
                    ? snapshots.reduce(
                          (results, snapshot) =>
                              snapshot.searchTerm === term ? restoreSearchedTask(results, snapshot.searched) : results,
                          prev,
                      )
                    : prev,
            );
            const ownerId = employeeIdRef.current;
            if (!ownerId) return;
            snapshots.forEach(({ unplanned: task }) => task && void cacheChecklistItem(ownerId, 'unplanned', task));
            snapshots.forEach(({ delegated: task }) => task && void cacheChecklistItem(ownerId, 'delegated', task));
            snapshots.forEach(({ repeating: task }) => task && void cacheChecklistItem(ownerId, 'repeating', task));
        },
        [setSearchResults, getSearchTerm],
    );

    const handleCheck = useCallback(
        (id: string) => {
            disable(id);
            const tabKind = activeTabConfig.kind;
            const snapshot = snapshotTask(id);
            const undo = () => {
                restoreTasks([snapshot]);
                enable(id);
            };

            if (tabKind === 'delegated') {
                const willVerify = snapshot.delegated?.completed_at != null;
                socket.emitLocal('checklists:verify', { id });
                enqueue({
                    message: willVerify ? 'Task will be verified' : 'Task will be completed',
                    undo: true,
                    onCommit: () =>
                        ChecklistService.verify(id).then(
                            () => enable(id),
                            (err) => {
                                undo();
                                enqueue({ message: failureMessage(err, 'Failed to verify task'), immediate: true });
                            },
                        ),
                    onUndo: undo,
                });
                return;
            }

            const unplannedTask = snapshot.searched.unplanned ?? snapshot.unplanned;
            socket.emitLocal('checklists:complete', {
                id,
                isSelf:
                    tabKind === 'repeating' ||
                    (unplannedTask?.kind === 'unplanned' && unplannedTask.assigner_id === user?.id),
            });
            enqueue({
                message: 'Task will be completed',
                undo: true,
                onCommit: () =>
                    ChecklistService.complete(id).then(
                        () => enable(id),
                        (err) => {
                            undo();
                            enqueue({ message: failureMessage(err, 'Failed to complete task'), immediate: true });
                        },
                    ),
                onUndo: undo,
            });
        },
        [disable, enable, activeTabConfig, user, enqueue, restoreTasks, snapshotTask],
    );

    const discontinueRepeating = useCallback(
        (id: string, onRestore?: () => void) => {
            const snapshots = repeatingRef.current.filter((t) => t.repeating_id === id).map((t) => snapshotTask(t.id));
            const undo = () => {
                restoreTasks(snapshots);
                onRestore?.();
            };
            socket.emitLocal('checklists:discontinue', { id });
            enqueue({
                message: 'Task will be discontinued',
                undo: true,
                onCommit: () => {
                    ChecklistService.discontinue(id).catch((err) => {
                        undo();
                        enqueue({ message: failureMessage(err, 'Failed to discontinue task'), immediate: true });
                    });
                },
                onUndo: undo,
            });
        },
        [enqueue, restoreTasks, snapshotTask],
    );

    const handleMenuAction = (payload: MenuActionPayload) => {
        const snapshot = snapshotTask(payload.id);
        const undo = () => restoreTasks([snapshot]);
        const queue = (message: string, send: () => Promise<unknown>, failure: string) =>
            enqueue({
                message,
                undo: true,
                onCommit: () => {
                    send().catch((err: Error) => {
                        undo();
                        enqueue({ message: failureMessage(err, failure), immediate: true });
                    });
                },
                onUndo: undo,
            });

        if (payload.type === 'postpone') {
            const newDate = payload.date!;
            socket.emitLocal('checklists:postpone', { id: payload.id, planned_at: newDate });
            queue(
                'Task will be postponed',
                () => ChecklistService.postpone(payload.id, newDate),
                'Failed to postpone task',
            );
        } else if (payload.type === 'withdraw') {
            socket.emitLocal('checklists:withdraw', { id: payload.id });
            queue('Task will be withdrawn', () => ChecklistService.withdraw(payload.id), 'Failed to withdraw task');
        } else if (payload.type === 'discontinue') {
            discontinueRepeating(payload.id);
        } else if (payload.type === 'revision') {
            const original = snapshot.delegated;
            if (!original) return;
            socket.emitLocal('checklists:revision', {
                task: { ...original, assigner_id: user?.id ?? null } as unknown as SocketTask,
            });
            queue(
                'Revision will be requested',
                () => ChecklistService.revision(payload.id),
                'Failed to request revision',
            );
        }
    };

    const loadedItems: TaskItemData[] =
        searchResults !== null
            ? activeTab === 'UNPLANNED'
                ? searchResults.unplanned.tasks
                : activeTab === 'REPEATING'
                  ? searchResults.repeating.tasks
                  : searchResults.delegated.tasks
            : activeTab === 'UNPLANNED'
              ? unplanned
              : activeTab === 'REPEATING'
                ? repeating
                : delegated;
    const viewFilters = searchResults === null ? listFilters : filters;
    const baseItems = activeTab === 'UNPLANNED' ? unplanned : activeTab === 'REPEATING' ? repeating : delegated;
    const searchTerm = searchResults === null ? undefined : getSearchTerm();
    const currentItems = useMemo(() => {
        const keywords = searchKeywords(searchTerm ?? '');
        const matchingPending = keywords.length
            ? baseItems.filter((task) => {
                  if (!task.id.startsWith('temp_')) return false;
                  const assigner = getEmployeeById(task.kind === 'unplanned' ? task.assigner_id : (employeeId ?? ''));
                  const doer = getEmployeeById(task.kind === 'delegated' ? task.doer_id : (employeeId ?? ''));
                  return matchesSearch(
                      keywords,
                      task.name,
                      task.priority,
                      searchDateTokens(task.planned_at),
                      assigner?.name,
                      assigner?.designation,
                      assigner?.department,
                      doer?.name,
                      doer?.designation,
                      doer?.department,
                  );
              })
            : [];
        return orderChecklistTasks([...loadedItems, ...matchingPending], viewFilters);
    }, [loadedItems, viewFilters, baseItems, searchTerm, getEmployeeById, employeeId]);

    const currentHasNext =
        searchResults !== null
            ? activeTab === 'UNPLANNED'
                ? searchResults.unplanned.hasNext
                : activeTab === 'REPEATING'
                  ? searchResults.repeating.hasNext
                  : searchResults.delegated.hasNext
            : activeTab === 'UNPLANNED'
              ? unplannedHasNext
              : activeTab === 'REPEATING'
                ? repeatingHasNext
                : delegatedHasNext;

    const currentLoadMore =
        searchResults !== null
            ? handleSearchLoadMore
            : activeTab === 'UNPLANNED'
              ? handleLoadMoreUnplanned
              : activeTab === 'REPEATING'
                ? handleLoadMoreRepeating
                : handleLoadMoreDelegated;

    const tabsWithBadges = useMemo(
        () =>
            visibleTabs.map((t) => ({
                ...t,
                badge:
                    searchResults !== null
                        ? t.id === 'UNPLANNED'
                            ? (searchResults.unplanned.tasks as UnplannedTaskData[]).filter(
                                  (x) => x.completed_at == null,
                              ).length
                            : t.id === 'REPEATING'
                              ? (searchResults.repeating.tasks as RepeatingTaskData[]).filter(
                                    (x) => x.completed_at == null,
                                ).length
                              : t.id === 'DELEGATED'
                                ? (searchResults.delegated.tasks as DelegatedTaskData[]).filter(
                                      (x) => x.verified_at == null,
                                  ).length
                                : undefined
                        : t.id === 'UNPLANNED'
                          ? unplanned.filter(
                                (task) => task.completed_at == null && matchesChecklistYear(task, listFilters.year),
                            ).length
                          : t.id === 'REPEATING'
                            ? repeating.filter((task) => matchesChecklistYear(task, listFilters.year)).length
                            : t.id === 'DELEGATED'
                              ? delegated.filter((task) => matchesChecklistYear(task, listFilters.year)).length
                              : undefined,
                onLongPress:
                    t.id === 'REPEATING'
                        ? () => {
                              setTab('REPEATING');
                              setBlueprintOpen(true);
                          }
                        : undefined,
            })),
        [visibleTabs, searchResults, unplanned, repeating, delegated, listFilters.year, setTab, setBlueprintOpen],
    );

    const createTaskLabel = `Create ${activeTabConfig.label.toLowerCase()} task`;
    const dialogTypeId = activeTab === 'REPEATING' ? 2 : activeTab === 'DELEGATED' ? 3 : 1;

    return {
        user,
        canWrite,
        tab: activeTab,
        setTab,
        currentItems,
        disabledIds: disabled.ids,
        pendingAddIds: pendingAdd.ids,
        currentHasNext,
        currentLoadMore,
        tabsWithBadges,
        createTaskLabel,
        dialogTypeId,
        dialogOpen,
        setDialogOpen,
        dialogInitialData,
        setDialogInitialData,
        dialogServerErrors: dialogServerErrors.serverErrors,
        clearDialogServerErrors: dialogServerErrors.clear,
        blueprintOpen,
        setBlueprintOpen,
        handleConfirm,
        handleCheck,
        handleMenuAction,
        discontinueRepeating,
    };
}
