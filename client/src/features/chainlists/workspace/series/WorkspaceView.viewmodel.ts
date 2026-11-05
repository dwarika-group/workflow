import { useState, useEffect, useRef, useCallback, startTransition } from 'react';
import type { SearchFilters } from 'providers/LayoutProvider';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import {
    ChainlistTimelineService,
    WorkspaceUnavailableError,
} from 'features/chainlists/shared/service/ChainlistTimelineService';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { collectTaskFileUrls, primeFileCache } from 'features/chainlists/shared/utility/attachmentCache';
import { getCurrentCoordinates } from 'utils/geolocation';
import type { DoerChoice, PointResolution, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import { collectDescendantIds, isEligibleForNewTask } from './WorkspaceView.model';
import {
    getCachedWorkspaceTasks,
    cacheWorkspaceTasks,
    cacheWorkspaceTask,
    removeCachedWorkspaceTask,
    removeCachedWorkspaceTasks,
    removeCachedWorkspaceBlueprint,
    reconcileCachedWorkspaceTasks,
} from './WorkspaceView.cache';
import type { BlueprintOption, WorkspaceTask } from './WorkspaceView.types';

const EMPTY_TASKS: WorkspaceTask[] = [];

interface TasksBucket {
    tasks: WorkspaceTask[];
    page: number;
    hasNext: boolean;
}

interface WorkspaceViewModelInput {
    blueprintOptions: BlueprintOption[];
    blueprints: ChainlistBlueprintData[];
    hasFreshBlueprints: boolean;
    filters: SearchFilters;
}

export function useWorkspaceViewModel({
    blueprintOptions,
    blueprints,
    hasFreshBlueprints,
    filters,
}: WorkspaceViewModelInput) {
    const { page } = useNavigationContext();
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const { enqueue } = useToastContext();
    const [dialogOpen, setDialogOpen] = useState(false);
    const scoped = useScopedStorage();
    const [storedBlueprintId, setStoredBlueprintId] = useState(() => scoped.get(ScopedKey.dialog.blueprint, ''));
    const isStoredBlueprintOffered = !!storedBlueprintId && blueprintOptions.some((b) => b.id === storedBlueprintId);
    const selectedBlueprintId = isStoredBlueprintOffered ? storedBlueprintId : null;
    const setSelectedBlueprintId = (id: string | null) => {
        const next = id ?? '';
        setStoredBlueprintId(next);
        scoped.set(ScopedKey.dialog.blueprint, next);
    };
    const [tasksByBlueprint, setTasksByBlueprint] = useState<Record<string, TasksBucket>>({});
    const [searchResults, setSearchResults] = useState<TasksBucket | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const fetchedBlueprintIdsRef = useRef<Set<string>>(new Set());
    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);
    const searchQueryRef = useRef(searchQuery);
    useEffect(() => {
        searchQueryRef.current = searchQuery;
    }, [searchQuery]);

    const ownerIdRef = useRef(employeeId);
    useEffect(() => {
        ownerIdRef.current = employeeId;
    }, [employeeId]);
    const blueprintsRef = useRef(blueprints);
    useEffect(() => {
        blueprintsRef.current = blueprints;
    }, [blueprints]);

    const forgetBlueprint = useCallback(
        (blueprintId: string) => {
            setStoredBlueprintId((current) => (current === blueprintId ? '' : current));
            if (scoped.get(ScopedKey.dialog.blueprint, '') === blueprintId) scoped.set(ScopedKey.dialog.blueprint, '');
            fetchedBlueprintIdsRef.current.delete(blueprintId);
            setTasksByBlueprint((prev) => {
                if (!(blueprintId in prev)) return prev;
                const { [blueprintId]: _forgotten, ...rest } = prev;
                return rest;
            });
            if (ownerIdRef.current) {
                void removeCachedWorkspaceBlueprint(
                    ownerIdRef.current,
                    collectDescendantIds(blueprintsRef.current, blueprintId),
                );
            }
        },
        [scoped],
    );

    useEffect(() => {
        if (hasFreshBlueprints && storedBlueprintId && !isStoredBlueprintOffered) forgetBlueprint(storedBlueprintId);
    }, [hasFreshBlueprints, storedBlueprintId, isStoredBlueprintOffered, forgetBlueprint]);

    const cachedTasksRef = useRef<WorkspaceTask[]>([]);
    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        getCachedWorkspaceTasks(employeeId).then((cached) => {
            if (!cancelled) cachedTasksRef.current = cached;
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    const [searchedBlueprintId, setSearchedBlueprintId] = useState(selectedBlueprintId);
    if (searchedBlueprintId !== selectedBlueprintId) {
        setSearchedBlueprintId(selectedBlueprintId);
        setSearchResults(null);
        setSearchQuery('');
    }

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedBlueprintIdsRef.current.clear();
    }, [reconnectTick]);

    useEffect(() => {
        if (page !== 'CHAINLISTS' || !selectedBlueprintId || fetchedBlueprintIdsRef.current.has(selectedBlueprintId))
            return;
        const blueprintId = selectedBlueprintId;
        fetchedBlueprintIdsRef.current.add(blueprintId);
        const family = collectDescendantIds(blueprints, blueprintId);
        const cachedForFamily = cachedTasksRef.current.filter((t) => family.has(t.blueprint_id));
        if (cachedForFamily.length > 0) {
            startTransition(() =>
                setTasksByBlueprint((prev) => ({
                    ...prev,
                    [blueprintId]: { tasks: cachedForFamily, page: 1, hasNext: false },
                })),
            );
        }
        ChainlistTimelineService.listWorkspaceTasks(blueprintId, filters.order, filters.year)
            .then(({ tasks, pagination }) => {
                startTransition(() =>
                    setTasksByBlueprint((prev) => ({
                        ...prev,
                        [blueprintId]: { tasks, page: pagination.current_page, hasNext: pagination.has_next },
                    })),
                );
                if (ownerIdRef.current) {
                    void reconcileCachedWorkspaceTasks(
                        ownerIdRef.current,
                        collectDescendantIds(blueprintsRef.current, blueprintId),
                        tasks,
                    );
                    primeFileCache(
                        tasks.flatMap((t) => collectTaskFileUrls(t.attachments)),
                        ownerIdRef.current,
                    );
                }
            })
            .catch((error: unknown) => {
                fetchedBlueprintIdsRef.current.delete(blueprintId);
                if (error instanceof WorkspaceUnavailableError) forgetBlueprint(blueprintId);
                enqueue({ message: 'Failed to load tasks' });
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selectedBlueprintId, enqueue, reconnectTick]);

    const filtersInitializedRef = useRef(false);
    useEffect(() => {
        if (!filtersInitializedRef.current) {
            filtersInitializedRef.current = true;
            return;
        }
        if (page !== 'CHAINLISTS' || !selectedBlueprintId || !fetchedBlueprintIdsRef.current.has(selectedBlueprintId))
            return;
        const blueprintId = selectedBlueprintId;
        if (searchQuery) {
            ChainlistTimelineService.searchWorkspaceTasks(blueprintId, searchQuery, filters.order, filters.year)
                .then(({ tasks, pagination }) =>
                    setSearchResults({ tasks, page: pagination.current_page, hasNext: pagination.has_next }),
                )
                .catch(() => enqueue({ message: 'Search failed' }));
            return;
        }
        ChainlistTimelineService.listWorkspaceTasks(blueprintId, filters.order, filters.year)
            .then(({ tasks, pagination }) => {
                startTransition(() =>
                    setTasksByBlueprint((prev) => ({
                        ...prev,
                        [blueprintId]: { tasks, page: pagination.current_page, hasNext: pagination.has_next },
                    })),
                );
                if (ownerIdRef.current) {
                    void reconcileCachedWorkspaceTasks(
                        ownerIdRef.current,
                        collectDescendantIds(blueprintsRef.current, blueprintId),
                        tasks,
                    );
                    primeFileCache(
                        tasks.flatMap((t) => collectTaskFileUrls(t.attachments)),
                        ownerIdRef.current,
                    );
                }
            })
            .catch((error: unknown) => {
                if (error instanceof WorkspaceUnavailableError) forgetBlueprint(blueprintId);
                enqueue({ message: 'Failed to load tasks' });
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, filters.year]);

    const searchTasks = (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => {
        if (!selectedBlueprintId) return;
        const trimmed = q.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        ChainlistTimelineService.searchWorkspaceTasks(selectedBlueprintId, trimmed, order, year)
            .then(({ tasks, pagination }) =>
                setSearchResults({ tasks, page: pagination.current_page, hasNext: pagination.has_next }),
            )
            .catch(() => enqueue({ message: 'Search failed' }));
    };

    const loadMoreTasks = async () => {
        if (!selectedBlueprintId) return;
        const blueprintId = selectedBlueprintId;
        const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
        if (!bucket?.hasNext) return;
        try {
            const result = searchQuery
                ? await ChainlistTimelineService.searchMoreWorkspaceTasks(
                      blueprintId,
                      searchQuery,
                      bucket.page + 1,
                      filters.order,
                      filters.year,
                  )
                : await ChainlistTimelineService.listMoreWorkspaceTasks(
                      blueprintId,
                      bucket.page + 1,
                      filters.order,
                      filters.year,
                  );
            const merged: TasksBucket = {
                tasks: [...bucket.tasks, ...result.tasks],
                page: result.pagination.current_page,
                hasNext: result.pagination.has_next,
            };
            if (searchQuery) setSearchResults(merged);
            else {
                setTasksByBlueprint((prev) => ({ ...prev, [blueprintId]: merged }));
                if (ownerIdRef.current) {
                    void cacheWorkspaceTasks(ownerIdRef.current, result.tasks);
                    primeFileCache(
                        result.tasks.flatMap((t) => collectTaskFileUrls(t.attachments)),
                        ownerIdRef.current,
                    );
                }
            }
        } catch {
            enqueue({ message: 'Failed to load more tasks' });
        }
    };

    const patchTasks = (matches: (task: WorkspaceTask) => boolean, patch: (task: WorkspaceTask) => WorkspaceTask) => {
        const patchedTasks: WorkspaceTask[] = [];
        const applyToBucket = (bucket: TasksBucket): TasksBucket => {
            let changed = false;
            const tasks = bucket.tasks.map((task) => {
                if (!matches(task)) return task;
                changed = true;
                const patched = patch(task);
                patchedTasks.push(patched);
                return patched;
            });
            return changed ? { ...bucket, tasks } : bucket;
        };
        setTasksByBlueprint((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const rootId of Object.keys(next)) {
                const patched = applyToBucket(next[rootId]);
                if (patched !== next[rootId]) {
                    next[rootId] = patched;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
        setSearchResults((prev) => (prev ? applyToBucket(prev) : prev));
        if (ownerIdRef.current && patchedTasks.length > 0) {
            void cacheWorkspaceTasks(ownerIdRef.current, patchedTasks);
        }
    };

    useSocketEvents(
        {
            'chainlists:timeline:task:resolve': ({ tasks }) => {
                const resolvedTaskIds = new Set(
                    tasks
                        .filter((t) => {
                            if (t.resolution !== null || t.planned_at === null) return true;
                            if (t.chosen_doer_id === null) return false;
                            const blueprint = blueprints.find((b) => b.id === t.blueprint_id);
                            return !isEligibleForNewTask(
                                blueprint,
                                t.step_id,
                                t.chosen_doer_id,
                                t.planned_at,
                                employeeId,
                            );
                        })
                        .map((t) => t.id),
                );

                setTasksByBlueprint((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const rootId of Object.keys(next)) {
                        const bucket = next[rootId];
                        const filteredTasks = bucket.tasks.filter((task) => !resolvedTaskIds.has(task.id));
                        if (filteredTasks.length !== bucket.tasks.length) {
                            next[rootId] = { ...bucket, tasks: filteredTasks };
                            changed = true;
                        }
                    }
                    return changed ? next : prev;
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const filteredTasks = prev.tasks.filter((task) => !resolvedTaskIds.has(task.id));
                    return filteredTasks.length !== prev.tasks.length ? { ...prev, tasks: filteredTasks } : prev;
                });
                if (ownerIdRef.current && resolvedTaskIds.size > 0) {
                    void removeCachedWorkspaceTasks(ownerIdRef.current, [...resolvedTaskIds]);
                }

                const stillActiveById = new Map(tasks.filter((t) => !resolvedTaskIds.has(t.id)).map((t) => [t.id, t]));
                if (stillActiveById.size > 0) {
                    patchTasks(
                        (task) => stillActiveById.has(task.id),
                        (task) => {
                            const update = stillActiveById.get(task.id)!;
                            return { ...task, remarks: update.remarks, attachments: update.attachments };
                        },
                    );
                }
            },
            'chainlists:workspace:task:create': ({ task }) => {
                const blueprint = blueprints.find((b) => b.id === task.blueprint_id);
                if (!isEligibleForNewTask(blueprint, task.step_id, task.chosen_doer_id, task.planned_at, employeeId))
                    return;

                const matchingRootIds = [...fetchedBlueprintIdsRef.current].filter((rootId) =>
                    collectDescendantIds(blueprints, rootId).has(task.blueprint_id),
                );
                if (matchingRootIds.length === 0) return;

                const workspaceTask: WorkspaceTask = {
                    id: task.id,
                    step_id: task.step_id,
                    step_name: task.step_name,
                    planned_at: task.planned_at,
                    duration: task.duration,
                    setting_file_upload: task.setting_file_upload,
                    setting_remarks: task.setting_remarks,
                    setting_record_location: task.setting_record_location,
                    attachments: task.attachments,
                    remarks: task.remarks,
                    row_id: task.row_id,
                    serial_number: task.serial_number,
                    form_data: task.form_data,
                    row_created_at: task.row_created_at,
                    project_id: task.project_id,
                    project_name: task.project_name,
                    blueprint_id: task.blueprint_id,
                    blueprint_name: task.blueprint_name,
                };

                setTasksByBlueprint((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const rootId of matchingRootIds) {
                        const bucket = next[rootId];
                        if (!bucket || bucket.tasks.some((t) => t.id === task.id)) continue;
                        next[rootId] = { ...bucket, tasks: [workspaceTask, ...bucket.tasks] };
                        changed = true;
                    }
                    return changed ? next : prev;
                });
                if (ownerIdRef.current) {
                    void cacheWorkspaceTask(ownerIdRef.current, workspaceTask);
                    primeFileCache(collectTaskFileUrls(workspaceTask.attachments), ownerIdRef.current);
                }
            },
            'chainlists:timeline:row:remove': ({ id }) => {
                const removedIds = new Set<string>();
                setTasksByBlueprint((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const rootId of Object.keys(next)) {
                        const bucket = next[rootId];
                        const filteredTasks = bucket.tasks.filter((task) => {
                            const matches = task.row_id === id;
                            if (matches) removedIds.add(task.id);
                            return !matches;
                        });
                        if (filteredTasks.length !== bucket.tasks.length) {
                            next[rootId] = { ...bucket, tasks: filteredTasks };
                            changed = true;
                        }
                    }
                    return changed ? next : prev;
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const filteredTasks = prev.tasks.filter((task) => task.row_id !== id);
                    return filteredTasks.length !== prev.tasks.length ? { ...prev, tasks: filteredTasks } : prev;
                });
                if (ownerIdRef.current && removedIds.size > 0) {
                    void removeCachedWorkspaceTasks(ownerIdRef.current, [...removedIds]);
                }
            },
            'pipelines:project:remove': ({ id }) => {
                const removedIds = new Set<string>();
                setTasksByBlueprint((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const rootId of Object.keys(next)) {
                        const bucket = next[rootId];
                        const filteredTasks = bucket.tasks.filter((task) => {
                            const matches = task.project_id === id;
                            if (matches) removedIds.add(task.id);
                            return !matches;
                        });
                        if (filteredTasks.length !== bucket.tasks.length) {
                            next[rootId] = { ...bucket, tasks: filteredTasks };
                            changed = true;
                        }
                    }
                    return changed ? next : prev;
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const filteredTasks = prev.tasks.filter((task) => task.project_id !== id);
                    return filteredTasks.length !== prev.tasks.length ? { ...prev, tasks: filteredTasks } : prev;
                });
                if (ownerIdRef.current && removedIds.size > 0) {
                    void removeCachedWorkspaceTasks(ownerIdRef.current, [...removedIds]);
                }
            },
            'pipelines:step:modify': ({ step }) => {
                patchTasks(
                    (task) => task.step_id === step.id,
                    (task) => ({
                        ...task,
                        step_name: step.name,
                        duration: step.duration,
                        setting_file_upload: step.setting_file_upload,
                        setting_remarks: step.setting_remarks,
                        setting_record_location: step.setting_record_location,
                    }),
                );
            },
            'pipelines:blueprint:modify': ({ blueprint }) => {
                patchTasks(
                    (task) => task.blueprint_id === blueprint.id,
                    (task) => ({ ...task, blueprint_name: blueprint.name }),
                );
            },
            'pipelines:project:modify': ({ project }) => {
                patchTasks(
                    (task) => task.project_id === project.id,
                    (task) => ({ ...task, project_name: project.name }),
                );
            },
        },
        [blueprints, employeeId],
    );

    const openDialog = () => setDialogOpen(true);
    const closeDialog = () => setDialogOpen(false);

    const selectBlueprint = (blueprintId: string) => {
        setSelectedBlueprintId(blueprintId);
        setDialogOpen(false);
    };

    const selectedBlueprint = blueprintOptions.find((b) => b.id === selectedBlueprintId) ?? null;

    const activeBucket = searchQuery
        ? searchResults
        : selectedBlueprintId
          ? tasksByBlueprint[selectedBlueprintId]
          : undefined;
    const tasks = activeBucket?.tasks ?? EMPTY_TASKS;
    const tasksHasNextPage = activeBucket?.hasNext ?? false;

    const resolveTask = useCallback(
        async (taskId: string, resolution: PointResolution) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const task = bucket?.tasks.find((t) => t.id === taskId);
            if (!task) return;

            let lat: number | undefined;
            let lng: number | undefined;
            if (task.setting_record_location) {
                try {
                    const coords = await getCurrentCoordinates();
                    lat = coords.lat;
                    lng = coords.lng;
                } catch (error) {
                    enqueue({ message: error instanceof Error ? error.message : 'Failed to get your location' });
                    return;
                }
            }

            const removeTask = (b: TasksBucket) => ({ ...b, tasks: b.tasks.filter((t) => t.id !== taskId) });
            const restoreTask = (b: TasksBucket) =>
                b.tasks.some((t) => t.id === taskId) ? b : { ...b, tasks: [task, ...b.tasks] };

            setTasksByBlueprint((prev) =>
                prev[blueprintId] ? { ...prev, [blueprintId]: removeTask(prev[blueprintId]) } : prev,
            );
            if (searchQuery) setSearchResults((prev) => (prev ? removeTask(prev) : prev));
            if (ownerIdRef.current) void removeCachedWorkspaceTask(ownerIdRef.current, taskId);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () =>
                    ChainlistService.resolveTask(task.project_id, taskId, resolution, lat, lng).then(
                        () => {},
                        () => {
                            setTasksByBlueprint((prev) =>
                                prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                            );
                            if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                            if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
                            enqueue({ message: 'Failed to resolve step', immediate: true });
                        },
                    ),
                onUndo: () => {
                    setTasksByBlueprint((prev) =>
                        prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                    );
                    if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                    if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
                },
            });
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue],
    );

    const chooseDoer = useCallback(
        (taskId: string, doerChoice: DoerChoice) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const task = bucket?.tasks.find((t) => t.id === taskId);
            if (!task) return;

            const removeTask = (b: TasksBucket) => ({ ...b, tasks: b.tasks.filter((t) => t.id !== taskId) });
            const restoreTask = (b: TasksBucket) =>
                b.tasks.some((t) => t.id === taskId) ? b : { ...b, tasks: [task, ...b.tasks] };

            setTasksByBlueprint((prev) =>
                prev[blueprintId] ? { ...prev, [blueprintId]: removeTask(prev[blueprintId]) } : prev,
            );
            if (searchQuery) setSearchResults((prev) => (prev ? removeTask(prev) : prev));
            if (ownerIdRef.current) void removeCachedWorkspaceTask(ownerIdRef.current, taskId);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () =>
                    ChainlistService.chooseTaskDoer(task.project_id, taskId, doerChoice).then(
                        () => {},
                        () => {
                            setTasksByBlueprint((prev) =>
                                prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                            );
                            if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                            if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
                            enqueue({ message: 'Failed to assign doer', immediate: true });
                        },
                    ),
                onUndo: () => {
                    setTasksByBlueprint((prev) =>
                        prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                    );
                    if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                    if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
                },
            });
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue],
    );

    const uploadTaskFiles = useCallback(
        async (taskId: string, files: File[]) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const existingTask = bucket?.tasks.find((t) => t.id === taskId);
            if (!existingTask) return;
            try {
                const task = await ChainlistService.uploadTaskFilesGrouped(
                    existingTask.project_id,
                    taskId,
                    files,
                    ownerIdRef.current,
                );
                let updatedTask: WorkspaceTask | undefined;
                const applyAttachments = (bucket: TasksBucket) => ({
                    ...bucket,
                    tasks: bucket.tasks.map((t) => {
                        if (t.id !== taskId) return t;
                        updatedTask = { ...t, attachments: task.attachments };
                        return updatedTask;
                    }),
                });
                setTasksByBlueprint((prev) =>
                    prev[blueprintId] ? { ...prev, [blueprintId]: applyAttachments(prev[blueprintId]) } : prev,
                );
                if (searchQuery) setSearchResults((prev) => (prev ? applyAttachments(prev) : prev));
                if (ownerIdRef.current && updatedTask) void cacheWorkspaceTask(ownerIdRef.current, updatedTask);
            } catch (error) {
                enqueue({ message: error instanceof Error ? error.message : 'Failed to upload files' });
            }
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue],
    );

    const saveRemarks = useCallback(
        async (taskId: string, remarks: string) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const existingTask = bucket?.tasks.find((t) => t.id === taskId);
            if (!existingTask) return;
            try {
                const task = await ChainlistService.updateTaskRemarks(existingTask.project_id, taskId, remarks);
                let updatedTask: WorkspaceTask | undefined;
                const applyRemarks = (bucket: TasksBucket) => ({
                    ...bucket,
                    tasks: bucket.tasks.map((t) => {
                        if (t.id !== taskId) return t;
                        updatedTask = { ...t, remarks: task.remarks };
                        return updatedTask;
                    }),
                });
                setTasksByBlueprint((prev) =>
                    prev[blueprintId] ? { ...prev, [blueprintId]: applyRemarks(prev[blueprintId]) } : prev,
                );
                if (searchQuery) setSearchResults((prev) => (prev ? applyRemarks(prev) : prev));
                if (ownerIdRef.current && updatedTask) void cacheWorkspaceTask(ownerIdRef.current, updatedTask);
            } catch (error) {
                enqueue({ message: error instanceof Error ? error.message : 'Failed to save remarks' });
            }
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue],
    );

    const removeRow = useCallback(
        (rowId: string) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const existingTask = bucket?.tasks.find((t) => t.row_id === rowId);
            if (!existingTask) return;

            const removedIds = (bucket?.tasks ?? []).filter((t) => t.row_id === rowId).map((t) => t.id);
            const removeTask = (b: TasksBucket) => ({ ...b, tasks: b.tasks.filter((t) => t.row_id !== rowId) });
            const restoreTask = (b: TasksBucket) =>
                b.tasks.some((t) => t.row_id === rowId) ? b : { ...b, tasks: [existingTask, ...b.tasks] };

            setTasksByBlueprint((prev) =>
                prev[blueprintId] ? { ...prev, [blueprintId]: removeTask(prev[blueprintId]) } : prev,
            );
            if (searchQuery) setSearchResults((prev) => (prev ? removeTask(prev) : prev));
            if (ownerIdRef.current && removedIds.length > 0) {
                void removeCachedWorkspaceTasks(ownerIdRef.current, removedIds);
            }

            enqueue({
                message: 'Entry will be deleted',
                undo: true,
                onCommit: () => {
                    ChainlistTimelineService.removeRow(existingTask.project_id, rowId).catch((error) => {
                        setTasksByBlueprint((prev) =>
                            prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                        );
                        if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                        if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, existingTask);
                        enqueue({
                            message: error instanceof Error ? error.message : 'Failed to remove row',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => {
                    setTasksByBlueprint((prev) =>
                        prev[blueprintId] ? { ...prev, [blueprintId]: restoreTask(prev[blueprintId]) } : prev,
                    );
                    if (searchQuery) setSearchResults((prev) => (prev ? restoreTask(prev) : prev));
                    if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, existingTask);
                },
            });
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue],
    );

    const deleteTaskAttachment = useCallback(
        (taskId: string, url: string) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const existingTask = bucket?.tasks.find((t) => t.id === taskId);
            const previousAttachments = existingTask?.attachments;
            if (!existingTask || !previousAttachments) return;

            const target = previousAttachments.find(
                (a): a is Extract<TaskAttachment, { type: 'photo' | 'document' }> =>
                    a.type !== 'location' && a.url === url,
            );
            if (!target) return;

            const applyAttachments = (attachments: TaskAttachment[]) => {
                let updatedTask: WorkspaceTask | undefined;
                const patch = (b: TasksBucket) => ({
                    ...b,
                    tasks: b.tasks.map((t) => {
                        if (t.id !== taskId) return t;
                        updatedTask = { ...t, attachments };
                        return updatedTask;
                    }),
                });
                setTasksByBlueprint((prev) =>
                    prev[blueprintId] ? { ...prev, [blueprintId]: patch(prev[blueprintId]) } : prev,
                );
                if (searchQuery) setSearchResults((prev) => (prev ? patch(prev) : prev));
                if (ownerIdRef.current && updatedTask) void cacheWorkspaceTask(ownerIdRef.current, updatedTask);
            };

            applyAttachments(previousAttachments.filter((a) => a.type === 'location' || a.url !== url));

            const isDocument = target.type === 'document';
            const type = target.type;
            enqueue({
                message: isDocument ? 'Document will be removed' : 'Photo will be removed',
                undo: true,
                onCommit: () => {
                    ChainlistService.removeTaskAttachment(
                        existingTask.project_id,
                        taskId,
                        type,
                        url,
                        ownerIdRef.current,
                    ).catch((error: unknown) => {
                        applyAttachments(previousAttachments);
                        enqueue({
                            message:
                                error instanceof Error
                                    ? error.message
                                    : isDocument
                                      ? 'Failed to remove document'
                                      : 'Failed to remove photo',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => applyAttachments(previousAttachments),
            });
        },
        [selectedBlueprintId, searchQuery, searchResults, tasksByBlueprint, enqueue],
    );

    const deleteFormPhoto = useCallback(
        (rowId: string, type: 'photo' | 'document', url: string) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const existingTask = bucket?.tasks.find((t) => t.row_id === rowId);
            if (!existingTask) return;

            const formFieldType = type === 'document' ? 'documents' : 'photos';
            const field = existingTask.form_data.find((f) => f.type === formFieldType);
            const previousUrls = Array.isArray(field?.data) ? field.data : [];
            if (!previousUrls.includes(url)) return;

            const applyUrls = (urls: string[]) => {
                const updatedTasks: WorkspaceTask[] = [];
                const patch = (b: TasksBucket) => ({
                    ...b,
                    tasks: b.tasks.map((t) => {
                        if (t.row_id !== rowId) return t;
                        const updated = {
                            ...t,
                            form_data: t.form_data.map((f) => (f.type === formFieldType ? { ...f, data: urls } : f)),
                        };
                        updatedTasks.push(updated);
                        return updated;
                    }),
                });
                setTasksByBlueprint((prev) =>
                    prev[blueprintId] ? { ...prev, [blueprintId]: patch(prev[blueprintId]) } : prev,
                );
                if (searchQuery) setSearchResults((prev) => (prev ? patch(prev) : prev));
                if (ownerIdRef.current && updatedTasks.length > 0) {
                    void cacheWorkspaceTasks(ownerIdRef.current, updatedTasks);
                }
            };

            applyUrls(previousUrls.filter((u) => u !== url));

            enqueue({
                message: type === 'document' ? 'Document will be removed' : 'Photo will be removed',
                undo: true,
                onCommit: () => {
                    ChainlistService.removeRowAttachment(
                        existingTask.project_id,
                        rowId,
                        type,
                        url,
                        ownerIdRef.current,
                    ).catch((error: unknown) => {
                        applyUrls(previousUrls);
                        enqueue({
                            message:
                                error instanceof Error
                                    ? error.message
                                    : type === 'document'
                                      ? 'Failed to remove document'
                                      : 'Failed to remove photo',
                            immediate: true,
                        });
                    });
                },
                onUndo: () => applyUrls(previousUrls),
            });
        },
        [selectedBlueprintId, searchQuery, searchResults, tasksByBlueprint, enqueue],
    );

    return {
        dialogOpen,
        openDialog,
        closeDialog,
        selectBlueprint,
        selectedBlueprint,
        tasks,
        tasksHasNextPage,
        loadMoreTasks,
        resolveTask,
        searchTasks,
        uploadTaskFiles,
        saveRemarks,
        chooseDoer,
        deleteTaskAttachment,
        deleteFormPhoto,
        removeRow,
    };
}
