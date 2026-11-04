import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { RefObject } from 'react';
import dayjs from 'utils/dayjs';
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
import { useChecklistTabs } from './useChecklistTabs';
import { useChecklistSearch } from './useChecklistSearch';

const toLocalDateStr = (d: Parameters<typeof dayjs>[0]): string => dayjs(d).format('YYYY-MM-DD');

export function useChecklistLayoutViewModel() {
    const { user } = useAuthContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('CHECKLISTS');
    const { query, filters, register, setHintText, onSearch } = appBar.search;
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

    const { searchResults, setSearchResults, handleSearchLoadMore } = useChecklistSearch({
        page,
        filters,
        query,
        onSearch,
        enqueue,
        activeTabKind: activeTabConfig.kind,
        canWrite,
    });

    const disabled = useIdSet();
    const pendingAdd = useIdSet();
    const [dialogOpen, setDialogOpen] = useState(false);
    const dialogServerErrors = useContentDialogServerErrors();
    const [dialogInitialData, setDialogInitialData] = useState<TaskData | null>(null);
    const [blueprintOpen, setBlueprintOpen] = useState(false);

    const fetchedRef = useRef({ unplanned: false, delegated: false, repeating: false });
    const pendingTempUnplannedRef = useRef<string[]>([]);
    const pendingTempDelegatedRef = useRef<string[]>([]);
    const pendingTempRepeatingRef = useRef<string[]>([]);
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const employeeId = user?.id ?? null;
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
        const result = await ChecklistService.getUnplanned(p);
        if (append) {
            applyPageResult(
                setUnplanned,
                setUnplannedPage,
                setUnplannedHasNext,
                result.tasks,
                result.pagination,
                'append',
            );
        } else {
            hasFreshUnplannedRef.current = true;
            startTransition(() => {
                setUnplanned((prev) => replaceByIdStable(prev, result.tasks, jsonEqual));
                setUnplannedPage(result.pagination.current_page);
                setUnplannedHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append) void cacheChecklistItems(employeeIdRef.current, 'unplanned', result.tasks);
            else void reconcileCachedChecklist(employeeIdRef.current, 'unplanned', result.tasks);
        }
    }, []);

    const loadDelegated = useCallback(async (p: number, append: boolean) => {
        const result = await ChecklistService.getDelegated(p);
        if (append) {
            applyPageResult(
                setDelegated,
                setDelegatedPage,
                setDelegatedHasNext,
                result.tasks,
                result.pagination,
                'append',
            );
        } else {
            hasFreshDelegatedRef.current = true;
            startTransition(() => {
                setDelegated((prev) => replaceByIdStable(prev, result.tasks, jsonEqual));
                setDelegatedPage(result.pagination.current_page);
                setDelegatedHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append) void cacheChecklistItems(employeeIdRef.current, 'delegated', result.tasks);
            else void reconcileCachedChecklist(employeeIdRef.current, 'delegated', result.tasks);
        }
    }, []);

    const loadRepeating = useCallback(async (p: number, append: boolean) => {
        const result = await ChecklistService.getRepeating(p);
        if (append) {
            applyPageResult(
                setRepeating,
                setRepeatingPage,
                setRepeatingHasNext,
                result.tasks,
                result.pagination,
                'append',
            );
        } else {
            hasFreshRepeatingRef.current = true;
            startTransition(() => {
                setRepeating((prev) => replaceByIdStable(prev, result.tasks, jsonEqual));
                setRepeatingPage(result.pagination.current_page);
                setRepeatingHasNext(result.pagination.has_next);
            });
        }
        if (employeeIdRef.current) {
            if (append) void cacheChecklistItems(employeeIdRef.current, 'repeating', result.tasks);
            else void reconcileCachedChecklist(employeeIdRef.current, 'repeating', result.tasks);
        }
    }, []);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = { unplanned: false, delegated: false, repeating: false };
    }, [reconnectTick]);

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
        Promise.all(tasks).catch(() => enqueue({ message: 'Failed to load tasks' }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, user?.id, canWrite, reconnectTick, enqueue, loadUnplanned, loadDelegated, loadRepeating]);

    useSocketEvents(
        {
            'checklists:create': ({ task }) => {
                if (!fetchedRef.current.unplanned && !fetchedRef.current.delegated) return;
                const me = userRef.current?.id;
                const isDoer = task.doer_id === me;
                const isAssigner = task.assigner_id === me;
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
                        completed_at: null,
                        verified_at: null,
                        frequency: (task.frequency ?? 'DAILY') as RepeatingTaskData['frequency'],
                    };
                    setRepeating((prev) => {
                        if (prev.some((t) => t.id === task.id)) return prev;
                        const temp = prev.find(isTempOf(pendingTempRepeatingRef));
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
                        completed_at: null,
                        verified_at: null,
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
                        completed_at: null,
                        verified_at: null,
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
                if (!fetchedRef.current.unplanned && !fetchedRef.current.delegated && !fetchedRef.current.repeating)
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
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: {
                                  ...prev.unplanned,
                                  tasks: prev.unplanned.tasks.map((t) =>
                                      t.id === id ? { ...t, completed_at: now } : t,
                                  ),
                              },
                              delegated: {
                                  ...prev.delegated,
                                  tasks: prev.delegated.tasks.map((t) =>
                                      t.id === id ? { ...t, completed_at: now } : t,
                                  ),
                              },
                              repeating: {
                                  ...prev.repeating,
                                  tasks: prev.repeating.tasks.map((t) =>
                                      t.id === id ? { ...t, completed_at: now } : t,
                                  ),
                              },
                          },
                );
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

    const handleConfirm = (payload: TaskData) => {
        const tabKind = activeTabConfig.kind;

        const pairs = payload.tasks.flatMap((task) =>
            payload.doer.map((doer) => ({ name: task.text, priority: task.priority, doer })),
        );

        const tempIds = pairs.map(() => `temp_${Date.now()}_${Math.random()}`);

        if (tabKind === 'unplanned' || tabKind === 'repeating') {
            if (tabKind === 'unplanned') {
                const optimisticItems: UnplannedTaskData[] = pairs.map((pair, i) => ({
                    kind: 'unplanned',
                    id: tempIds[i],
                    name: pair.name,
                    priority: pair.priority,
                    planned_at: payload.date?.toISOString() ?? new Date().toISOString(),
                    completed_at: null,
                    verified_at: null,
                    assigner_id: user?.id ?? '',
                }));
                setUnplanned((prev) => [...optimisticItems, ...prev]);
                pendingTempUnplannedRef.current.push(...tempIds);
                if (employeeIdRef.current)
                    void cacheChecklistItems(employeeIdRef.current, 'unplanned', optimisticItems);
            } else {
                const optimisticItems: RepeatingTaskData[] = pairs.map((pair, i) => ({
                    kind: 'repeating',
                    id: tempIds[i],
                    repeating_id: `temp_recurring_${i}`,
                    name: pair.name,
                    priority: pair.priority,
                    planned_at: payload.date?.toISOString() ?? new Date().toISOString(),
                    completed_at: null,
                    verified_at: null,
                    frequency: (payload.frequency ?? 'DAILY') as RepeatingTaskData['frequency'],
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
                planned_at: payload.date?.toISOString() ?? new Date().toISOString(),
                completed_at: null,
                verified_at: null,
                doer_id: pair.doer.id,
            }));
            setDelegated((prev) => [...optimisticItems, ...prev]);
            pendingTempDelegatedRef.current.push(...tempIds);
            if (employeeIdRef.current) void cacheChecklistItems(employeeIdRef.current, 'delegated', optimisticItems);
        }

        addPending(tempIds);
        setDialogOpen(false);
        setDialogInitialData(null);

        enqueue({
            message: `${pairs.length === 1 ? 'Task' : 'Tasks'} will be created`,
            undo: true,
            onCommit: () => {
                removePending(tempIds);
                return ChecklistService.create(
                    pairs.map((pair) => ({
                        name: pair.name,
                        priority: pair.priority,
                        doer_id: pair.doer.id,
                        planned_at: toLocalDateStr(payload.date ?? new Date()),
                        frequency: payload.frequency ?? undefined,
                    })),
                )
                    .then(() => {
                        if (tabKind === 'repeating') void loadRepeating(1, false);
                    })
                    .catch((err) => {
                        if (tabKind === 'unplanned')
                            setUnplanned((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                        else if (tabKind === 'repeating')
                            setRepeating((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                        else setDelegated((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                        if (employeeIdRef.current)
                            void removeCachedChecklistItems(employeeIdRef.current, tabKind, tempIds);
                        clearPendingTempIds(tabKind, tempIds);
                        dialogServerErrors.captureFailure(err);
                        enqueue({
                            message: err.message || 'Failed to create tasks',
                            immediate: true,
                        });
                        throw err;
                    });
            },
            onUndo: () => {
                removePending(tempIds);
                if (tabKind === 'unplanned') {
                    setUnplanned((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                } else if (tabKind === 'repeating') {
                    setRepeating((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                } else {
                    setDelegated((prev) => prev.filter((t) => !tempIds.includes(t.id)));
                }
                if (employeeIdRef.current) void removeCachedChecklistItems(employeeIdRef.current, tabKind, tempIds);
                clearPendingTempIds(tabKind, tempIds);
            },
            restore: () => {
                setDialogInitialData(payload);
                dialogServerErrors.restore();
                setDialogOpen(true);
            },
        });
    };

    const handleCheck = useCallback(
        (id: string) => {
            disable(id);
            const tabKind = activeTabConfig.kind;

            const now = new Date().toISOString();

            if (tabKind === 'unplanned') {
                const task = unplanned.find((t) => t.id === id);
                const isSelf = task?.assigner_id === user?.id;

                const applyCompleted = (completedAt: string | null) => {
                    if (isSelf) {
                        setUnplanned((prev) =>
                            completedAt === null
                                ? task && !prev.some((t) => t.id === id)
                                    ? [task, ...prev]
                                    : prev
                                : prev.filter((t) => t.id !== id),
                        );
                        if (employeeIdRef.current) {
                            if (completedAt === null && task)
                                void cacheChecklistItem(employeeIdRef.current, 'unplanned', task);
                            else if (completedAt !== null)
                                void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', id);
                        }
                    } else {
                        setUnplanned((prev) =>
                            prev.map((t) => (t.id === id ? { ...t, completed_at: completedAt } : t)),
                        );
                        if (task && employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'unplanned', {
                                ...task,
                                completed_at: completedAt,
                            });
                    }
                    setSearchResults((prev) =>
                        !prev
                            ? prev
                            : {
                                  ...prev,
                                  unplanned: {
                                      ...prev.unplanned,
                                      tasks: prev.unplanned.tasks.map((t) =>
                                          t.id === id ? { ...t, completed_at: completedAt } : t,
                                      ),
                                  },
                              },
                    );
                };

                applyCompleted(now);

                enqueue({
                    message: 'Task will be completed',
                    undo: true,
                    onCommit: () =>
                        ChecklistService.complete(id).then(
                            () => enable(id),
                            (err) => {
                                applyCompleted(null);
                                enable(id);
                                enqueue({ message: err.message || 'Failed to complete task', immediate: true });
                            },
                        ),
                    onUndo: () => {
                        applyCompleted(null);
                        enable(id);
                    },
                });
            } else if (tabKind === 'repeating') {
                const original = repeating.find((t) => t.id === id);
                const applyCompleted = (completed: boolean) => {
                    setRepeating((prev) =>
                        completed
                            ? prev.filter((t) => t.id !== id)
                            : original && !prev.some((t) => t.id === id)
                              ? [original, ...prev]
                              : prev,
                    );
                    if (employeeIdRef.current) {
                        if (completed) void removeCachedChecklistItem(employeeIdRef.current, 'repeating', id);
                        else if (original) void cacheChecklistItem(employeeIdRef.current, 'repeating', original);
                    }
                };

                applyCompleted(true);
                setSearchResults((prev) =>
                    !prev
                        ? prev
                        : {
                              ...prev,
                              repeating: {
                                  ...prev.repeating,
                                  tasks: prev.repeating.tasks.map((t) =>
                                      t.id === id ? { ...t, completed_at: now } : t,
                                  ),
                              },
                          },
                );

                enqueue({
                    message: 'Task will be completed',
                    undo: true,
                    onCommit: () =>
                        ChecklistService.complete(id).then(
                            () => enable(id),
                            (err) => {
                                applyCompleted(false);
                                enable(id);
                                enqueue({ message: err.message || 'Failed to complete task', immediate: true });
                            },
                        ),
                    onUndo: () => {
                        applyCompleted(false);
                        enable(id);
                    },
                });
            } else if (tabKind === 'delegated') {
                const original = delegated.find((t) => t.id === id);
                const willVerify = original?.completed_at != null;
                const applyVerified = (verified: boolean) => {
                    setDelegated((prev) =>
                        verified
                            ? prev.filter((t) => t.id !== id)
                            : original && !prev.some((t) => t.id === id)
                              ? [original, ...prev]
                              : prev,
                    );
                    if (employeeIdRef.current) {
                        if (verified) void removeCachedChecklistItem(employeeIdRef.current, 'delegated', id);
                        else if (original) void cacheChecklistItem(employeeIdRef.current, 'delegated', original);
                    }
                };

                applyVerified(true);
                setSearchResults((prev) =>
                    !prev
                        ? prev
                        : {
                              ...prev,
                              delegated: {
                                  ...prev.delegated,
                                  tasks: prev.delegated.tasks.map((t) =>
                                      t.id === id ? { ...t, verified_at: now } : t,
                                  ),
                              },
                          },
                );

                enqueue({
                    message: willVerify ? 'Task will be verified' : 'Task will be completed',
                    undo: true,
                    onCommit: () =>
                        ChecklistService.verify(id).then(
                            () => enable(id),
                            (err) => {
                                applyVerified(false);
                                enable(id);
                                enqueue({ message: err.message || 'Failed to verify task', immediate: true });
                            },
                        ),
                    onUndo: () => {
                        applyVerified(false);
                        enable(id);
                    },
                });
            }
        },
        [disable, enable, activeTabConfig, unplanned, user, delegated, repeating, enqueue, setSearchResults],
    );

    const discontinueRepeating = useCallback(
        (id: string, onRestore?: () => void) => {
            const siblings = repeating.filter((t) => t.repeating_id === id);
            const siblingIds = siblings.map((t) => t.id);
            setRepeating((prev) => prev.filter((t) => t.repeating_id !== id));
            if (employeeIdRef.current) void removeCachedChecklistItems(employeeIdRef.current, 'repeating', siblingIds);

            enqueue({
                message: 'Task will be discontinued',
                undo: true,
                onCommit: () => {
                    ChecklistService.discontinue(id).catch((err) => {
                        setRepeating((prev) => [...siblings, ...prev]);
                        if (employeeIdRef.current)
                            void cacheChecklistItems(employeeIdRef.current, 'repeating', siblings);
                        onRestore?.();
                        enqueue({
                            message: err.message || 'Failed to discontinue task',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => {
                    setRepeating((prev) => [...siblings, ...prev]);
                    if (employeeIdRef.current) void cacheChecklistItems(employeeIdRef.current, 'repeating', siblings);
                    onRestore?.();
                },
            });
        },
        [repeating, enqueue],
    );

    const handleMenuAction = (payload: MenuActionPayload) => {
        if (payload.type === 'postpone') {
            const originalUnplanned = unplanned.find((t) => t.id === payload.id);
            const originalDelegated = delegated.find((t) => t.id === payload.id);
            const newDate = payload.date!;

            if (originalUnplanned) {
                setUnplanned((prev) => prev.map((t) => (t.id === payload.id ? { ...t, planned_at: newDate } : t)));
                if (employeeIdRef.current)
                    void cacheChecklistItem(employeeIdRef.current, 'unplanned', {
                        ...originalUnplanned,
                        planned_at: newDate,
                    });
            }
            if (originalDelegated) {
                setDelegated((prev) => prev.map((t) => (t.id === payload.id ? { ...t, planned_at: newDate } : t)));
                if (employeeIdRef.current)
                    void cacheChecklistItem(employeeIdRef.current, 'delegated', {
                        ...originalDelegated,
                        planned_at: newDate,
                    });
            }

            enqueue({
                message: 'Task will be postponed',
                undo: true,
                onCommit: () => {
                    ChecklistService.postpone(payload.id, newDate).catch((err) => {
                        if (originalUnplanned) {
                            setUnplanned((prev) => prev.map((t) => (t.id === payload.id ? originalUnplanned : t)));
                            if (employeeIdRef.current)
                                void cacheChecklistItem(employeeIdRef.current, 'unplanned', originalUnplanned);
                        }
                        if (originalDelegated) {
                            setDelegated((prev) => prev.map((t) => (t.id === payload.id ? originalDelegated : t)));
                            if (employeeIdRef.current)
                                void cacheChecklistItem(employeeIdRef.current, 'delegated', originalDelegated);
                        }
                        enqueue({
                            message: err.message || 'Failed to postpone task',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => {
                    if (originalUnplanned) {
                        setUnplanned((prev) => prev.map((t) => (t.id === payload.id ? originalUnplanned : t)));
                        if (employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'unplanned', originalUnplanned);
                    }
                    if (originalDelegated) {
                        setDelegated((prev) => prev.map((t) => (t.id === payload.id ? originalDelegated : t)));
                        if (employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'delegated', originalDelegated);
                    }
                },
            });
        } else if (payload.type === 'withdraw') {
            const originalUnplanned = unplanned.find((t) => t.id === payload.id);
            const originalDelegated = delegated.find((t) => t.id === payload.id);

            if (originalUnplanned) setUnplanned((prev) => prev.filter((t) => t.id !== payload.id));
            if (originalDelegated) setDelegated((prev) => prev.filter((t) => t.id !== payload.id));
            if (employeeIdRef.current) {
                if (originalUnplanned) void removeCachedChecklistItem(employeeIdRef.current, 'unplanned', payload.id);
                if (originalDelegated) void removeCachedChecklistItem(employeeIdRef.current, 'delegated', payload.id);
            }

            enqueue({
                message: 'Task will be withdrawn',
                undo: true,
                onCommit: () => {
                    ChecklistService.withdraw(payload.id).catch((err) => {
                        if (originalUnplanned) {
                            setUnplanned((prev) => [originalUnplanned, ...prev]);
                            if (employeeIdRef.current)
                                void cacheChecklistItem(employeeIdRef.current, 'unplanned', originalUnplanned);
                        }
                        if (originalDelegated) {
                            setDelegated((prev) => [originalDelegated, ...prev]);
                            if (employeeIdRef.current)
                                void cacheChecklistItem(employeeIdRef.current, 'delegated', originalDelegated);
                        }
                        enqueue({
                            message: err.message || 'Failed to withdraw task',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => {
                    if (originalUnplanned) {
                        setUnplanned((prev) => [originalUnplanned, ...prev]);
                        if (employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'unplanned', originalUnplanned);
                    }
                    if (originalDelegated) {
                        setDelegated((prev) => [originalDelegated, ...prev]);
                        if (employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'delegated', originalDelegated);
                    }
                },
            });
        } else if (payload.type === 'discontinue') {
            discontinueRepeating(payload.id);
        } else if (payload.type === 'revision') {
            const original = delegated.find((t) => t.id === payload.id);
            if (!original) return;
            setDelegated((prev) => prev.map((t) => (t.id === payload.id ? { ...t, completed_at: null } : t)));
            if (employeeIdRef.current)
                void cacheChecklistItem(employeeIdRef.current, 'delegated', { ...original, completed_at: null });

            enqueue({
                message: 'Revision will be requested',
                undo: true,
                onCommit: () => {
                    ChecklistService.revision(payload.id).catch((err) => {
                        setDelegated((prev) => prev.map((t) => (t.id === payload.id ? original : t)));
                        if (employeeIdRef.current)
                            void cacheChecklistItem(employeeIdRef.current, 'delegated', original);
                        enqueue({
                            message: err.message || 'Failed to request revision',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => {
                    setDelegated((prev) => prev.map((t) => (t.id === payload.id ? original : t)));
                    if (employeeIdRef.current) void cacheChecklistItem(employeeIdRef.current, 'delegated', original);
                },
            });
        }
    };

    const currentItems: TaskItemData[] =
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
                          ? unplanned.filter((task) => task.completed_at == null).length
                          : t.id === 'REPEATING'
                            ? repeating.length
                            : t.id === 'DELEGATED'
                              ? delegated.length
                              : undefined,
                onLongPress:
                    t.id === 'REPEATING'
                        ? () => {
                              setTab('REPEATING');
                              setBlueprintOpen(true);
                          }
                        : undefined,
            })),
        [visibleTabs, searchResults, unplanned, repeating, delegated, setTab, setBlueprintOpen],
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
