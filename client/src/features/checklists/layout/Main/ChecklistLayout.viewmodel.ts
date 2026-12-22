import { chainlistDateSearchFields } from '@shared/chainlist-search';
import { processTime } from 'features/checklists/utility/functions';
import { FREQUENCY_LABEL } from 'components/Picker/FrequencyPicker/FrequencyPicker.model';
import { matchesSearchFields, searchKeywords } from 'utils/searchKeywords';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import dayjs from 'utils/dayjs';
import { TIMEZONE } from 'config/env';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import { useStoredList } from 'hooks/useStoredList';
import { useAuthContext, useHasWriteAccess, useModuleMode } from 'providers/AuthProvider';
import { useAppBar, useTimeFilters } from 'providers/LayoutProvider';
import type { TimeFilters } from 'providers/LayoutProvider';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import type { UndoableAction } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { serverFieldErrorsOf, useDialog } from 'components';
import { mergeById, restoreById } from 'utils/pagination';
import {
    CHECKLIST_BLUEPRINTS_STORE,
    CHECKLIST_KINDS,
    CHECKLIST_STORE,
    pendingChecklistTasks,
    updateChecklist,
    updateChecklistBlueprints,
} from './ChecklistLayout.cache';
import type { ChecklistKind, ChecklistKindData } from './ChecklistLayout.cache';
import type { MenuActionPayload } from 'features/checklists/record/Main';
import type {
    UnplannedTaskData,
    DelegatedTaskData,
    RepeatingTaskData,
    TaskItemData,
} from 'features/checklists/series/Main/ChecklistItem.types';
import type { TaskData } from 'features/checklists/dialog/Main/ChecklistDialog.types';
import type { ChecklistTaskDialogInstance } from './ChecklistLayout.types';
import { ChecklistService } from 'features/checklists/service/ChecklistService';
import type {
    BlueprintRecord,
    BlueprintRule,
    ChecklistTaskRecord,
    CreateTaskPayload,
} from 'features/checklists/service/ChecklistService';
import { useChecklistTabs } from './useChecklistTabs';
import { socket } from 'services/socketClient';
import {
    completeSearchedTask,
    findSearchedTask,
    restoreSearchedTask,
    orderChecklistTasks,
    previewRepeatingDates,
    replaceChecklistPage,
} from './ChecklistLayout.model';
import type { ChecklistTaskSnapshot } from './ChecklistLayout.model';
import type { ChecklistRemarksDraft } from 'features/checklists/dialog/Remarks/ChecklistRemarksDialog';
import { syncRemarksDraft } from 'features/checklists/dialog/Remarks/ChecklistRemarksDialog.model';
import { useChecklistSearch } from './useChecklistSearch';
import { ApiEndpoint, failureMessage, operationQueue, type OperationReconciliation } from 'services/apiClient';

const TASK_WRITE_ENDPOINTS = new Set<ApiEndpoint>([
    ApiEndpoint.checklist.complete,
    ApiEndpoint.checklist.verify,
    ApiEndpoint.checklist.postpone,
    ApiEndpoint.checklist.remarks,
    ApiEndpoint.checklist.revision,
]);

const isTaskRecord = (data: unknown): data is ChecklistTaskRecord =>
    typeof data === 'object' && data !== null && typeof (data as { id?: unknown }).id === 'string';

const toLocalDateStr = (d: Parameters<typeof dayjs>[0]): string => dayjs(d).format('YYYY-MM-DD');

type ListPage = { page: number; hasNext: boolean };

const FIRST_PAGES: Record<ChecklistKind, ListPage> = {
    unplanned: { page: 1, hasNext: false },
    repeating: { page: 1, hasNext: false },
    delegated: { page: 1, hasNext: false },
};

const LIST_FETCHERS: Record<
    ChecklistKind,
    (
        page: number,
        filters: Pick<TimeFilters, 'order'>,
    ) => Promise<{ tasks: TaskItemData[]; pagination: { current_page: number; has_next: boolean } }>
> = {
    unplanned: (page, filters) => ChecklistService.getUnplanned(page, filters),
    repeating: (page, filters) => ChecklistService.getRepeating(page, filters),
    delegated: (page, filters) => ChecklistService.getDelegated(page, filters),
};

const pendingTempIds: Record<ChecklistKind, string[]> = { unplanned: [], repeating: [], delegated: [] };

const taskWithId = (id: string) => (task: TaskItemData) => task.id === id;
const taskOfRule = (repeatingId: string) => (task: TaskItemData) =>
    task.kind === 'repeating' && task.repeating_id === repeatingId;

export function useChecklistLayoutViewModel() {
    const { user } = useAuthContext();
    const { getEmployeeById } = useEmployeeContext();
    const { enqueue } = useToastContext();
    const appBar = useAppBar('CHECKLISTS');
    const { query, filters: searchFilters, register, setHintText, onSearch } = appBar.search;
    const filters = useTimeFilters(searchFilters);
    const listFilters = useMemo(() => ({ order: filters.order }), [filters.order]);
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

    const remarksDialog = useDialog<ChecklistRemarksDraft>();

    const employeeId = user?.id ?? null;
    const unplanned = useStoredList<UnplannedTaskData>(employeeId, CHECKLIST_STORE.unplanned);
    const delegated = useStoredList<DelegatedTaskData>(employeeId, CHECKLIST_STORE.delegated);
    const repeating = useStoredList<RepeatingTaskData>(employeeId, CHECKLIST_STORE.repeating);
    const [listPages, setListPages] = useState(FIRST_PAGES);

    const reconnectTick = useSocketReconnectTick();
    const {
        searchResults,
        setSearchResults,
        holdSearchedTasks,
        handleSearchLoadMore,
        refreshAssignedTask,
        getSearchTerm,
        refreshActiveSearch,
    } = useChecklistSearch({
        page,
        filters,
        query,
        onSearch,
        enqueue,
        activeTabKind: activeTabConfig.kind,
        canWrite,
        reconnectTick,
    });
    const enqueueHeld = useCallback(
        <T>(match: (task: TaskItemData) => boolean, action: UndoableAction<T>) => {
            const release = holdSearchedTasks(match);
            return enqueueUndoable(enqueue, {
                ...action,
                settle: () => {
                    try {
                        action.settle?.();
                    } finally {
                        release();
                    }
                },
            });
        },
        [enqueue, holdSearchedTasks],
    );
    const searchResultsRef = useRef(searchResults);
    useEffect(() => {
        searchResultsRef.current = searchResults;
    }, [searchResults]);

    const disabled = useIdSet();
    const disabledBlueprints = useIdSet();
    const discontinuingRules = useIdSet();
    const pendingAdd = useIdSet();
    const taskDialog = useDialog<ChecklistTaskDialogInstance>();
    const blueprintDialog = useDialog<true>();

    const fetchedRef = useRef({ unplanned: false, delegated: false, repeating: false });
    const loadedListFiltersRef = useRef<Partial<Record<ChecklistKind, typeof listFilters>>>({});
    const pendingTempRef = useRef(pendingTempIds);
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const employeeIdRef = useRef(employeeId);
    useEffect(() => {
        employeeIdRef.current = employeeId;
    }, [employeeId]);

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

    const updateList = useCallback(
        <K extends ChecklistKind>(kind: K, update: (tasks: ChecklistKindData[K][]) => ChecklistKindData[K][]) => {
            const ownerId = employeeIdRef.current;
            return ownerId ? updateChecklist(ownerId, kind, update) : Promise.resolve();
        },
        [],
    );

    const disable = disabled.add;
    const enable = disabled.remove;
    const addPending = pendingAdd.addMany;
    const removePending = pendingAdd.removeMany;

    const listArrivals = useRef<Partial<Record<TaskItemData['kind'], Set<string>>>>({});

    const loadList = useCallback(
        async (kind: ChecklistKind, p: number, append: boolean) => {
            const requestedFilters = listFiltersRef.current;
            if (append && loadedListFiltersRef.current[kind] !== requestedFilters) return;
            const arrivals = new Set<string>();
            if (!append) listArrivals.current[kind] = arrivals;
            const result = await LIST_FETCHERS[kind](p, requestedFilters).finally(() => {
                if (listArrivals.current[kind] === arrivals) delete listArrivals.current[kind];
            });
            if (listFiltersRef.current !== requestedFilters) return;
            if (!append) loadedListFiltersRef.current[kind] = requestedFilters;
            const incoming = result.tasks as ChecklistKindData[typeof kind][];
            await updateList(kind, (tasks) =>
                append
                    ? mergeById(tasks, incoming)
                    : replaceChecklistPage(tasks, incoming, arrivals, pendingTempRef.current[kind]),
            );
            setListPages((pages) => ({
                ...pages,
                [kind]: { page: result.pagination.current_page, hasNext: result.pagination.has_next },
            }));
        },
        [updateList],
    );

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
                loadList('unplanned', 1, false).catch((e) => {
                    ref.unplanned = false;
                    throw e;
                }),
            );
        }
        if (canWrite && !ref.delegated) {
            ref.delegated = true;
            tasks.push(
                loadList('delegated', 1, false).catch((e) => {
                    ref.delegated = false;
                    throw e;
                }),
            );
        }
        if (!ref.repeating) {
            ref.repeating = true;
            tasks.push(
                loadList('repeating', 1, false).catch((e) => {
                    ref.repeating = false;
                    throw e;
                }),
            );
        }
        Promise.all(tasks).catch((error) => enqueue({ message: failureMessage(error, 'Failed to load tasks') }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, user?.id, canWrite, reconnectTick, listFilters, enqueue, loadList]);

    const applyTaskChanges = (
        id: string,
        changes: Partial<Pick<TaskItemData, 'remarks' | 'planned_at' | 'completed_at'>>,
        syncDraft = true,
    ) => {
        const apply = <T extends TaskItemData>(task: T): T => (task.id === id ? { ...task, ...changes } : task);
        CHECKLIST_KINDS.forEach((kind) => void updateList(kind, (tasks) => tasks.map(apply)));
        setSearchResults(
            (results) =>
                results && {
                    unplanned: { ...results.unplanned, tasks: results.unplanned.tasks.map(apply) },
                    repeating: { ...results.repeating, tasks: results.repeating.tasks.map(apply) },
                    delegated: { ...results.delegated, tasks: results.delegated.tasks.map(apply) },
                },
        );

        const { remarks } = changes;
        if (syncDraft && remarks !== undefined) remarksDialog.update((draft) => syncRemarksDraft(draft, id, remarks));
    };

    const updateRemarksDraft = remarksDialog.update;
    const applyTaskRecord = useCallback(
        (record: ChecklistTaskRecord) => {
            const changes = {
                remarks: record.remarks ?? null,
                planned_at: record.planned_at,
                completed_at: record.completed_at ?? null,
                verified_at: record.verified_at ?? null,
            };
            const apply = <T extends TaskItemData>(task: T): T =>
                task.id === record.id ? { ...task, ...changes } : task;
            const listed: Record<ChecklistKind, (task: TaskItemData) => boolean> = {
                unplanned: (task) => !task.verified_at,
                repeating: (task) => !task.completed_at && !task.verified_at,
                delegated: (task) => !task.verified_at,
            };
            CHECKLIST_KINDS.forEach(
                (kind) =>
                    void updateList(kind, (tasks) =>
                        tasks.map(apply).filter((task) => task.id !== record.id || listed[kind](task)),
                    ),
            );
            setSearchResults(
                (results) =>
                    results && {
                        unplanned: { ...results.unplanned, tasks: results.unplanned.tasks.map(apply) },
                        repeating: { ...results.repeating, tasks: results.repeating.tasks.map(apply) },
                        delegated: { ...results.delegated, tasks: results.delegated.tasks.map(apply) },
                    },
            );
            updateRemarksDraft((draft) => syncRemarksDraft(draft, record.id, changes.remarks));
        },
        [updateList, setSearchResults, updateRemarksDraft],
    );

    const applyTaskResult = useCallback(
        (id: string) => (record: ChecklistTaskRecord | null | undefined) => {
            if (record === undefined) return;
            if (record) applyTaskRecord(record);
            else socket.emitLocal('checklists:withdraw', { id });
        },
        [applyTaskRecord],
    );

    const createdTaskKind = (task: ChecklistTaskRecord): ChecklistKind | null => {
        const me = userRef.current?.id;
        const isDoer = task.doer_id === me;
        if (task.repeating_id) return isDoer ? 'repeating' : null;
        return isDoer ? 'unplanned' : task.assigner_id === me ? 'delegated' : null;
    };

    const placeCreatedTask = (task: ChecklistTaskRecord) => {
        const me = userRef.current?.id;
        const isDoer = task.doer_id === me;
        const isAssigner = task.assigner_id === me;
        const kind = createdTaskKind(task);
        if (kind && (!task.completed_at || !task.verified_at)) listArrivals.current[kind]?.add(task.id);
        if (task.completed_at && task.verified_at) return;
        if (
            !fetchedRef.current.unplanned &&
            !fetchedRef.current.delegated &&
            !fetchedRef.current.repeating &&
            !searchResultsRef.current
        )
            return;
        const isTempOf = (kind: ChecklistKind) => (t: { id: string; name: string; priority: string }) =>
            pendingTempRef.current[kind].includes(t.id) && t.name.trim() === task.name && t.priority === task.priority;

        if (task.repeating_id) {
            if (!fetchedRef.current.repeating || !isDoer) return;
            const repeatingTask: RepeatingTaskData = {
                kind: 'repeating',
                id: task.id,
                repeating_id: task.repeating_id,
                doer_id: task.doer_id,
                name: task.name,
                remarks: task.remarks,
                priority: task.priority,
                planned_at: task.planned_at,
                completed_at: task.completed_at ?? null,
                verified_at: task.verified_at ?? null,
                frequency: (task.frequency ?? 'DAILY') as RepeatingTaskData['frequency'],
            };
            void updateList('repeating', (prev) => {
                if (prev.some((t) => t.id === task.id)) return prev;
                const temp = prev.find(
                    (item) =>
                        isTempOf('repeating')(item) &&
                        item.planned_at.slice(0, 10) === task.planned_at.slice(0, 10) &&
                        item.frequency === repeatingTask.frequency,
                );
                if (!temp) return [repeatingTask, ...prev];
                return prev.map((t) => (t.id === temp.id ? repeatingTask : t));
            });
            return;
        }

        if (isDoer) {
            const unplannedTask: UnplannedTaskData = {
                kind: 'unplanned',
                id: task.id,
                name: task.name,
                remarks: task.remarks,
                priority: task.priority,
                planned_at: task.planned_at,
                completed_at: task.completed_at ?? null,
                verified_at: task.verified_at ?? null,
                assigner_id: task.assigner_id!,
                doer_id: task.doer_id,
            };
            void updateList('unplanned', (prev) => {
                if (prev.some((t) => t.id === task.id)) return prev;
                const temp = prev.find((t) => isTempOf('unplanned')(t) && t.doer_id === task.doer_id);
                if (!temp) return [unplannedTask, ...prev];
                return prev.map((t) => (t.id === temp.id ? unplannedTask : t));
            });

            if (isAssigner) {
                void updateList('delegated', (prev) => {
                    const temp = prev.find((t) => isTempOf('delegated')(t) && t.doer_id === me);
                    return temp ? prev.filter((t) => t.id !== temp.id) : prev;
                });
            }
        }

        if (isAssigner && !isDoer) {
            const delegatedTask: DelegatedTaskData = {
                kind: 'delegated',
                id: task.id,
                name: task.name,
                remarks: task.remarks,
                priority: task.priority,
                planned_at: task.planned_at,
                completed_at: task.completed_at ?? null,
                verified_at: task.verified_at ?? null,
                doer_id: task.doer_id,
            };
            void updateList('delegated', (prev) => {
                if (prev.some((t) => t.id === task.id)) return prev;
                const temp = prev.find((t) => isTempOf('delegated')(t) && t.doer_id === task.doer_id);
                if (!temp) return [delegatedTask, ...prev];
                return prev.map((t) => (t.id === temp.id ? delegatedTask : t));
            });
        }
    };

    const applyRepeatingRemarks = (repeatingId: string, remarks: string | null) => {
        const apply = <T extends TaskItemData>(task: T): T =>
            task.kind === 'repeating' && task.repeating_id === repeatingId ? { ...task, remarks } : task;
        void updateList('repeating', (tasks) => tasks.map(apply));
        setSearchResults(
            (results) =>
                results && {
                    ...results,
                    repeating: { ...results.repeating, tasks: results.repeating.tasks.map(apply) },
                },
        );
    };

    const applyBlueprintResult = (repeatingId: string) => (rule: BlueprintRecord | null | undefined) => {
        if (rule === undefined) return;
        if (rule) {
            const remarks = rule.remarks ?? null;
            applyRepeatingRemarks(repeatingId, remarks);
            remarksDialog.update((draft) => syncRemarksDraft(draft, repeatingId, remarks, 'repeating'));
            return;
        }
        socket.emitLocal('checklists:discontinue', { id: repeatingId });
        const ownerId = employeeIdRef.current;
        if (ownerId)
            void updateChecklistBlueprints(ownerId, (rules) => rules.filter((item) => item.id !== repeatingId));
    };

    useSocketEvents(
        {
            'checklists:create': ({ task }) => {
                const kind = createdTaskKind(task);
                if (kind) {
                    void refreshAssignedTask(kind, task.id).catch((error) =>
                        enqueue({ message: failureMessage(error, 'Failed to refresh tasks') }),
                    );
                }
                placeCreatedTask(task);
            },

            'checklists:complete': ({ id, isSelf, completed_at }) => {
                if (
                    !fetchedRef.current.unplanned &&
                    !fetchedRef.current.delegated &&
                    !fetchedRef.current.repeating &&
                    !searchResultsRef.current
                )
                    return;
                const now = completed_at ?? new Date().toISOString();
                const complete = <T extends TaskItemData>(t: T): T => (t.id === id ? { ...t, completed_at: now } : t);
                void updateList('unplanned', (prev) => (isSelf ? prev.filter((t) => t.id !== id) : prev.map(complete)));
                void updateList('delegated', (prev) => prev.map(complete));
                void updateList('repeating', (prev) => prev.filter((t) => t.id !== id));
                setSearchResults((prev) => (prev ? completeSearchedTask(prev, id, now, isSelf === true) : prev));
            },

            'checklists:verify': ({ id, completed_at, verified_at }) => {
                const now = verified_at ?? new Date().toISOString();
                void updateList('unplanned', (prev) => prev.filter((t) => t.id !== id));
                void updateList('delegated', (prev) => prev.filter((t) => t.id !== id));
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              unplanned: {
                                  ...prev.unplanned,
                                  tasks: prev.unplanned.tasks.map((t) =>
                                      t.id === id
                                          ? {
                                                ...t,
                                                completed_at: completed_at ?? t.completed_at ?? now,
                                                verified_at: now,
                                            }
                                          : t,
                                  ),
                              },
                              delegated: {
                                  ...prev.delegated,
                                  tasks: prev.delegated.tasks.map((t) =>
                                      t.id === id
                                          ? {
                                                ...t,
                                                completed_at: completed_at ?? t.completed_at ?? now,
                                                verified_at: now,
                                            }
                                          : t,
                                  ),
                              },
                          },
                );
            },

            'checklists:postpone': ({ id, planned_at, remarks }) => {
                applyTaskChanges(id, { planned_at, ...(remarks !== undefined && { remarks }) });
                refreshActiveSearch();
            },
            'checklists:remarks': ({ id, remarks }) => {
                applyTaskChanges(id, { remarks });
                refreshActiveSearch();
            },
            'checklists:repeating:remarks': ({ repeating_id, remarks }) => {
                applyRepeatingRemarks(repeating_id, remarks);
                remarksDialog.update((draft) => syncRemarksDraft(draft, repeating_id, remarks, 'repeating'));
                refreshActiveSearch();
            },

            'checklists:withdraw': ({ id }) => {
                CHECKLIST_KINDS.forEach((kind) => void updateList(kind, (prev) => prev.filter((t) => t.id !== id)));
                setSearchResults((prev) =>
                    !prev
                        ? null
                        : {
                              ...prev,
                              repeating: { ...prev.repeating, tasks: prev.repeating.tasks.filter((t) => t.id !== id) },
                              unplanned: { ...prev.unplanned, tasks: prev.unplanned.tasks.filter((t) => t.id !== id) },
                              delegated: { ...prev.delegated, tasks: prev.delegated.tasks.filter((t) => t.id !== id) },
                          },
                );
            },

            'checklists:discontinue': ({ id, optimistic }) => {
                void updateList('repeating', (prev) => prev.filter((t) => t.repeating_id !== id));
                if (!optimistic) refreshActiveSearch();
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
                applyTaskChanges(task.id, {
                    completed_at: null,
                    ...(task.remarks !== undefined && { remarks: task.remarks }),
                });
                if (task.doer_id !== userRef.current?.id) return;
                void refreshAssignedTask('unplanned', task.id).catch((error) =>
                    enqueue({ message: failureMessage(error, 'Failed to refresh tasks') }),
                );
                if (!fetchedRef.current.unplanned) return;
                const unplannedTask: UnplannedTaskData = {
                    kind: 'unplanned',
                    id: task.id,
                    name: task.name,
                    remarks: task.remarks,
                    priority: task.priority,
                    planned_at: task.planned_at,
                    completed_at: null,
                    verified_at: null,
                    assigner_id: task.assigner_id!,
                    doer_id: task.doer_id,
                };
                void updateList('unplanned', (prev) =>
                    prev.some((item) => item.id === task.id) ? prev : [unplannedTask, ...prev],
                );
            },
        },
        [],
    );

    useEffect(() => {
        if (!employeeId) return;
        const reconcileChecklist = ({ endpoint, params, status, optimisticIds, data }: OperationReconciliation) => {
            const id = params?.id;
            if (optimisticIds?.length) {
                const ids = new Set(optimisticIds);
                CHECKLIST_KINDS.forEach((kind) => {
                    void updateList(kind, (items) => items.filter((task) => !ids.has(task.id)));
                    pendingTempRef.current[kind] = pendingTempRef.current[kind].filter((item) => !ids.has(item));
                });
            }
            if (id && endpoint === ApiEndpoint.checklist.withdraw && status === 204) {
                socket.emitLocal('checklists:withdraw', { id });
                return;
            }
            if (id && endpoint === ApiEndpoint.checklist.discontinue && status === 204) {
                socket.emitLocal('checklists:discontinue', { id });
                return;
            }
            if (id && TASK_WRITE_ENDPOINTS.has(endpoint)) {
                if (status === 404) {
                    socket.emitLocal('checklists:withdraw', { id });
                    return;
                }
                if (status === 409 && isTaskRecord(data)) {
                    applyTaskRecord(data);
                    return;
                }
            }

            const ownerId = employeeIdRef.current;
            if (!ownerId) return;
            void (async () => {
                const isBlueprint = endpoint === ApiEndpoint.checklist.repeatingRemarks;
                if (id && isBlueprint) {
                    const { rules } = await ChecklistService.getBlueprints();
                    if (employeeIdRef.current !== ownerId) return;
                    await updateChecklistBlueprints(ownerId, () => rules);
                    if (!rules.some((rule) => rule.id === id)) {
                        socket.emitLocal('checklists:discontinue', { id });
                        return;
                    }
                }
                const idsToEvict = new Set([...(id && !isBlueprint ? [id] : []), ...(optimisticIds ?? [])]);
                if (idsToEvict.size) {
                    await Promise.all(
                        CHECKLIST_KINDS.map((kind) =>
                            updateList(kind, (items) => items.filter((task) => !idsToEvict.has(task.id))),
                        ),
                    );
                }
                if (employeeIdRef.current !== ownerId) return;
                refreshActiveSearch();
                await Promise.all([
                    loadList('unplanned', 1, false),
                    loadList('repeating', 1, false),
                    ...(canWrite ? [loadList('delegated', 1, false)] : []),
                ]);
            })().catch((error) => {
                enqueue({ message: failureMessage(error, 'Failed to refresh tasks'), immediate: true });
            });
        };
        return operationQueue.onReconciliation(reconcileChecklist, ({ endpoint }) => endpoint.startsWith('checklist.'));
    }, [employeeId, canWrite, enqueue, loadList, updateList, refreshActiveSearch, applyTaskRecord]);

    const loadMore = useCallback(
        async (kind: ChecklistKind) => {
            const { page: current, hasNext } = listPages[kind];
            if (!hasNext) return;
            await loadList(kind, current + 1, true);
        },
        [listPages, loadList],
    );

    const { closedDates, leaveDates } = useCalendarContext();

    const handleConfirm = (payload: TaskData, instance: ChecklistTaskDialogInstance, close: () => void) => {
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
        if (tabKind === 'repeating' && reportedPastDate && payload.frequency) {
            const frequency = payload.frequency;
            const dateKey = (doerId: string, name: string, date: string) =>
                JSON.stringify([doerId, name.trim().toLowerCase(), date.slice(0, 10)]);
            const occupied = new Set(
                [...unplannedRef.current, ...repeatingRef.current, ...delegatedRef.current].map((task) =>
                    dateKey(task.doer_id, task.name, task.planned_at),
                ),
            );
            occurrences = pairs.flatMap((pair, ruleIndex) => {
                const dates = previewRepeatingDates(
                    plannedAt,
                    today,
                    frequency,
                    (date) => closedDates.has(date) || !!leaveDates.get(date)?.has(pair.doer.id),
                );
                requests[ruleIndex].backfill_dates = dates;
                return dates.flatMap((date) => {
                    const key = dateKey(pair.doer.id, pair.name, date);
                    if (occupied.has(key)) return [];
                    occupied.add(key);
                    return [{ ...pair, plannedAt: date, ruleIndex }];
                });
            });
        }
        const tempIds = (tabKind !== 'repeating' || plannedAt <= today ? occurrences : []).map(
            () => `temp_${Date.now()}_${Math.random()}`,
        );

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
                    doer_id: pair.doer.id,
                }));
                pendingTempRef.current.unplanned.push(...tempIds);
                void updateList('unplanned', (prev) => [...optimisticItems, ...prev]);
            } else if (tempIds.length > 0) {
                const ruleIds = requests.map(() => `temp_recurring_${Date.now()}_${Math.random()}`);
                const optimisticItems: RepeatingTaskData[] = occurrences.map((occurrence, i) => ({
                    kind: 'repeating',
                    id: tempIds[i],
                    repeating_id: ruleIds[occurrence.ruleIndex],
                    doer_id: occurrence.doer.id,
                    name: occurrence.name,
                    priority: occurrence.priority,
                    planned_at: occurrence.plannedAt,
                    completed_at: occurrence.plannedAt < today ? occurrence.plannedAt : null,
                    verified_at: occurrence.plannedAt < today ? occurrence.plannedAt : null,
                    frequency: payload.frequency ?? 'DAILY',
                }));
                pendingTempRef.current.repeating.push(...tempIds);
                void updateList('repeating', (prev) => [...optimisticItems, ...prev]);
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
            pendingTempRef.current.delegated.push(...tempIds);
            void updateList('delegated', (prev) => [...optimisticItems, ...prev]);
        }

        const removeTemps = () => {
            void updateList(tabKind, (prev) => prev.filter((task) => !tempIds.includes(task.id)));
            pendingTempRef.current[tabKind] = pendingTempRef.current[tabKind].filter((id) => !tempIds.includes(id));
        };

        addPending(tempIds);
        close();

        enqueueUndoable(enqueue, {
            message: `${occurrences.length > 1 || pairs.length > 1 ? 'Tasks' : 'Task'} will be created`,
            failure: 'Failed to create tasks',
            commit: () => ChecklistService.create(requests, tempIds),
            onSuccess: (created) => {
                if (created === undefined) return;
                created?.forEach(placeCreatedTask);
                removeTemps();
            },
            revert: removeTemps,
            settle: () => removePending(tempIds),
            reopen: (error) =>
                taskDialog.open({
                    typeId: instance.typeId,
                    initialData: payload,
                    serverErrors: serverFieldErrorsOf(error),
                }),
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
            CHECKLIST_KINDS.forEach(
                (kind) =>
                    void updateList(kind, (prev) =>
                        snapshots.reduce(
                            (list, snapshot) => restoreById(list, snapshot[kind] as ChecklistKindData[typeof kind]),
                            prev,
                        ),
                    ),
            );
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
        },
        [setSearchResults, getSearchTerm, updateList],
    );

    const handleCheck = useCallback(
        (id: string) => {
            disable(id);
            const tabKind = activeTabConfig.kind;
            const snapshot = snapshotTask(id);
            const revert = () => restoreTasks([snapshot]);
            const settle = () => enable(id);

            if (tabKind === 'delegated') {
                const willVerify = snapshot.delegated?.completed_at != null;
                socket.emitLocal('checklists:verify', { id });
                enqueueHeld(taskWithId(id), {
                    message: willVerify ? 'Task will be verified' : 'Task will be completed',
                    failure: 'Failed to verify task',
                    commit: () => ChecklistService.verify(id),
                    onSuccess: applyTaskResult(id),
                    revert,
                    settle,
                    pending: pendingChecklistTasks(employeeIdRef.current, [id], ['unplanned', 'delegated']),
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
            enqueueHeld(taskWithId(id), {
                message: 'Task will be completed',
                failure: 'Failed to complete task',
                commit: () => ChecklistService.complete(id),
                onSuccess: applyTaskResult(id),
                revert,
                settle,
                pending: pendingChecklistTasks(employeeIdRef.current, [id]),
            });
        },
        [disable, enable, activeTabConfig, user, enqueueHeld, restoreTasks, snapshotTask, applyTaskResult],
    );

    const discontinueRepeating = useCallback(
        (id: string) => {
            const taskIds = new Set(
                [...repeatingRef.current, ...(searchResultsRef.current?.repeating.tasks ?? [])]
                    .filter((task) => task.kind === 'repeating' && task.repeating_id === id)
                    .map((task) => task.id),
            );
            const snapshots = [...taskIds].map(snapshotTask);
            const ownerId = employeeIdRef.current;
            let removedRule: BlueprintRule | undefined;
            let removedIndex = 0;
            discontinuingRules.add(id);
            socket.emitLocal('checklists:discontinue', { id, optimistic: true });
            if (ownerId)
                void updateChecklistBlueprints(ownerId, (rules) => {
                    removedIndex = rules.findIndex((rule) => rule.id === id);
                    removedRule = rules[removedIndex];
                    return rules.filter((rule) => rule.id !== id);
                });
            enqueueHeld(taskOfRule(id), {
                message: 'Task will be discontinued',
                failure: 'Failed to discontinue task',
                commit: () => ChecklistService.discontinue(id),
                revert: () => {
                    restoreTasks(snapshots);
                    if (ownerId && removedRule)
                        void updateChecklistBlueprints(ownerId, (rules) =>
                            restoreById(rules, removedRule, removedIndex),
                        );
                    discontinuingRules.remove(id);
                },
                pending: [
                    ...pendingChecklistTasks(ownerId, [...taskIds], ['repeating']),
                    { employeeId: ownerId, store: CHECKLIST_BLUEPRINTS_STORE, ids: [id] },
                ],
            });
        },
        [enqueueHeld, restoreTasks, snapshotTask, discontinuingRules],
    );

    const handleMenuAction = (payload: MenuActionPayload) => {
        const snapshot = snapshotTask(payload.id);
        if (payload.type === 'withdraw') {
            socket.emitLocal('checklists:withdraw', { id: payload.id });
            enqueueHeld(taskWithId(payload.id), {
                message: 'Task will be withdrawn',
                failure: 'Failed to withdraw task',
                commit: () => ChecklistService.withdraw(payload.id),
                revert: () => restoreTasks([snapshot]),
                pending: pendingChecklistTasks(employeeIdRef.current, [payload.id]),
            });
            return;
        }

        const task =
            snapshot.unplanned ??
            snapshot.delegated ??
            snapshot.repeating ??
            snapshot.searched.unplanned ??
            snapshot.searched.delegated ??
            snapshot.searched.repeating;
        if (task && !task.id.startsWith('temp_')) remarksDialog.open({ task, type: payload.type });
    };

    const saveRemarks = (
        draft: ChecklistRemarksDraft,
        values: NonNullable<ChecklistRemarksDraft['values']>,
        close: () => void,
    ) => {
        const {
            type,
            task: { id },
        } = draft;
        if (id.startsWith('temp_') || (type === 'postpone' && !values.date)) return;
        const snapshot = snapshotTask(id);
        const remarks = values.remarks.trim();
        const changedRemarks = remarks !== (draft.task.remarks ?? '');
        const changes = {
            ...(changedRemarks && { remarks: remarks || null }),
            ...(type === 'postpone' && values.date && { planned_at: values.date }),
            ...(type === 'revision' && { completed_at: null }),
        };
        const repeatingId = draft.task.kind === 'repeating' ? draft.task.repeating_id : null;
        const unlock = () => {
            enable(id);
            if (repeatingId) disabledBlueprints.remove(repeatingId);
        };
        const send = {
            remarks: () => ChecklistService.updateRemarks(id, remarks),
            postpone: () => ChecklistService.postpone(id, values.date!, changedRemarks ? remarks : undefined),
            revision: () => ChecklistService.revision(id, changedRemarks ? remarks : undefined),
        };
        const messages = {
            remarks: ['Remarks will be updated', 'Failed to update remark'],
            postpone: ['Task will be postponed', 'Failed to postpone task'],
            revision: ['Revision will be requested', 'Failed to request revision'],
        } as const;
        const action = {
            message: messages[type][0],
            failure: messages[type][1],
            settle: unlock,
            reopen: () => remarksDialog.open({ ...draft, values }),
        };

        close();
        disable(id);
        if (repeatingId) {
            disabledBlueprints.add(repeatingId);
            const ruleTaskIds = repeatingRef.current
                .filter((task) => task.repeating_id === repeatingId)
                .map((task) => task.id);
            applyRepeatingRemarks(repeatingId, remarks);
            enqueueHeld(taskOfRule(repeatingId), {
                ...action,
                commit: () => ChecklistService.updateRepeatingRemarks(repeatingId, remarks),
                onSuccess: applyBlueprintResult(repeatingId),
                revert: () => applyRepeatingRemarks(repeatingId, draft.task.remarks ?? null),
                pending: pendingChecklistTasks(employeeIdRef.current, ruleTaskIds, ['repeating']),
            });
            return;
        }
        applyTaskChanges(id, changes, false);
        enqueueHeld(taskWithId(id), {
            ...action,
            commit: send[type],
            onSuccess: applyTaskResult(id),
            revert: () => restoreTasks([snapshot]),
            pending: pendingChecklistTasks(employeeIdRef.current, [id]),
        });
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
    const baseItems = activeTab === 'UNPLANNED' ? unplanned : activeTab === 'REPEATING' ? repeating : delegated;
    const searchTerm = searchResults === null ? undefined : getSearchTerm();
    const currentItems = useMemo(() => {
        const keywords = searchKeywords(searchTerm ?? '');
        const matchingPending = keywords.length
            ? baseItems.filter((task) => {
                  if (!task.id.startsWith('temp_')) return false;
                  const assigner = getEmployeeById(task.kind === 'unplanned' ? task.assigner_id : (employeeId ?? ''));
                  const doer = getEmployeeById(task.doer_id);
                  const finished = task.kind === 'delegated' ? task.verified_at : task.completed_at;
                  return matchesSearchFields(keywords, [
                      task.name,
                      task.remarks,
                      task.priority,
                      task.priority !== 'LOW' ? `${task.priority} priority` : undefined,
                      task.kind === 'repeating' ? FREQUENCY_LABEL[task.frequency] : 'Once',
                      task.kind === 'delegated' || (task.kind === 'unplanned' && task.assigner_id !== task.doer_id)
                          ? undefined
                          : 'Self assigned',
                      ...chainlistDateSearchFields(dayjs(task.planned_at.slice(0, 10)).toISOString(), TIMEZONE),
                      ...chainlistDateSearchFields(task.completed_at, TIMEZONE),
                      ...chainlistDateSearchFields(task.verified_at, TIMEZONE),
                      finished ? 'Completed' : processTime(task.planned_at),
                      !finished
                          ? task.completed_at
                              ? task.kind === 'delegated'
                                  ? 'Verify'
                                  : 'Verifying'
                              : 'Complete'
                          : undefined,
                      assigner?.name,
                      assigner?.designation,
                      assigner?.department,
                      doer?.name,
                      doer?.designation,
                      doer?.department,
                  ]);
              })
            : [];
        return orderChecklistTasks([...loadedItems, ...matchingPending], listFilters);
    }, [loadedItems, listFilters, baseItems, searchTerm, getEmployeeById, employeeId]);

    const currentHasNext =
        searchResults !== null
            ? activeTab === 'UNPLANNED'
                ? searchResults.unplanned.hasNext
                : activeTab === 'REPEATING'
                  ? searchResults.repeating.hasNext
                  : searchResults.delegated.hasNext
            : listPages[activeTabConfig.kind].hasNext;

    const currentLoadMore = searchResults !== null ? handleSearchLoadMore : () => loadMore(activeTabConfig.kind);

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
                              blueprintDialog.open(true);
                          }
                        : undefined,
            })),
        [visibleTabs, searchResults, unplanned, repeating, delegated, setTab, blueprintDialog],
    );

    const createTaskLabel = `Create ${activeTabConfig.label.toLowerCase()} task`;
    const dialogTypeId = activeTab === 'REPEATING' ? 2 : activeTab === 'DELEGATED' ? 3 : 1;

    return {
        user,
        canWrite,
        tab: activeTab,
        setTab,
        currentItems,
        disabledIds: new Set([
            ...disabled.ids,
            ...currentItems.flatMap((task) =>
                task.kind === 'repeating' && disabledBlueprints.ids.has(task.repeating_id) ? [task.id] : [],
            ),
        ]),
        pendingAddIds: pendingAdd.ids,
        currentHasNext,
        currentLoadMore,
        tabsWithBadges,
        createTaskLabel,
        dialogTypeId,
        taskDialog,
        blueprintDialog,
        handleConfirm,
        handleCheck,
        handleMenuAction,
        remarksDialog,
        saveRemarks,
        discontinueRepeating,
        discontinuingRuleIds: discontinuingRules.ids,
    };
}
