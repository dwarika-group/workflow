import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { SearchFilters } from 'providers/LayoutProvider';
import { mergeById, jsonEqual, replaceByIdStable } from 'utils/pagination';
import type { PaginationMeta } from 'utils/pagination';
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
import { queueFileRemoval } from 'features/chainlists/shared/utility/removedFiles';
import { queueRowRemoval } from 'features/chainlists/shared/utility/removedRows';
import { useRemovedFiles } from 'features/chainlists/shared/hooks/useRemovedFiles';
import { useRemovedRows } from 'features/chainlists/shared/hooks/useRemovedRows';
import { getCurrentCoordinates } from 'utils/geolocation';
import type { DoerChoice, PointResolution, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import {
    collectDescendantIds,
    isEligibleForNewTask,
    sortWorkspaceTasks,
    matchesWorkspaceSearch,
    withoutRemovedTaskFiles,
} from './WorkspaceView.model';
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
import { failureMessage } from 'services/apiClient';

const EMPTY_TASKS: WorkspaceTask[] = [];

interface TasksBucket {
    tasks: WorkspaceTask[];
    page: number;
    hasNext: boolean;
}

const toBucket = ({ tasks, pagination }: { tasks: WorkspaceTask[]; pagination: PaginationMeta }): TasksBucket => ({
    tasks,
    page: pagination.current_page,
    hasNext: pagination.has_next,
});

interface WorkspaceViewModelInput {
    blueprintOptions: BlueprintOption[];
    blueprints: ChainlistBlueprintData[];
    projects: ChainlistProjectData[];
    pendingIds: Set<string>;
    hasFreshBlueprints: boolean;
    filters: SearchFilters;
}

export function useWorkspaceViewModel({
    blueprintOptions,
    blueprints,
    projects,
    pendingIds,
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
    const selectedBlueprintId =
        isStoredBlueprintOffered || (storedBlueprintId && pendingIds.size > 0) ? storedBlueprintId : null;
    const setSelectedBlueprintId = (id: string | null) => {
        const next = id ?? '';
        setStoredBlueprintId(next);
        scoped.set(ScopedKey.dialog.blueprint, next);
    };
    const [tasksByBlueprint, setTasksByBlueprint] = useState<Record<string, TasksBucket>>({});
    const [searchResults, setSearchResults] = useState<TasksBucket | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [workspaceRevision, setWorkspaceRevision] = useState(0);
    const workspaceRevisionRef = useRef(0);
    const [pendingDoerChoices, setPendingDoerChoices] = useState(() => new Map<string, DoerChoice>());
    const finishDoerChoice = useCallback((taskId: string) => {
        setPendingDoerChoices((previous) => {
            const next = new Map(previous);
            next.delete(taskId);
            return next;
        });
    }, []);
    const fetchedBlueprintIdsRef = useRef<Set<string>>(new Set());
    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);
    const searchQueryRef = useRef(searchQuery);
    const searchBlueprintRef = useRef(selectedBlueprintId);
    useEffect(() => {
        searchBlueprintRef.current = selectedBlueprintId;
    }, [selectedBlueprintId]);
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
        if (hasFreshBlueprints && pendingIds.size === 0 && storedBlueprintId && !isStoredBlueprintOffered)
            forgetBlueprint(storedBlueprintId);
    }, [hasFreshBlueprints, pendingIds, storedBlueprintId, isStoredBlueprintOffered, forgetBlueprint]);

    const applyListedTasks = (blueprintId: string, result: { tasks: WorkspaceTask[]; pagination: PaginationMeta }) => {
        startTransition(() =>
            setTasksByBlueprint((prev) => ({
                ...prev,
                [blueprintId]: {
                    ...toBucket(result),
                    tasks: replaceByIdStable(prev[blueprintId]?.tasks ?? EMPTY_TASKS, result.tasks, jsonEqual),
                },
            })),
        );
        if (ownerIdRef.current) {
            void reconcileCachedWorkspaceTasks(
                ownerIdRef.current,
                collectDescendantIds(blueprintsRef.current, blueprintId),
                result.tasks,
            );
            primeFileCache(
                result.tasks.flatMap((t) => collectTaskFileUrls(t.attachments)),
                ownerIdRef.current,
            );
        }
    };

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
    const handledReconnectTickRef = useRef(reconnectTick);
    useEffect(() => {
        if (handledReconnectTickRef.current === reconnectTick) return;
        handledReconnectTickRef.current = reconnectTick;
        fetchedBlueprintIdsRef.current.clear();
    }, [reconnectTick]);

    useEffect(() => {
        if (
            page !== 'CHAINLISTS' ||
            !selectedBlueprintId ||
            !isStoredBlueprintOffered ||
            fetchedBlueprintIdsRef.current.has(selectedBlueprintId)
        )
            return;
        const blueprintId = selectedBlueprintId;
        fetchedBlueprintIdsRef.current.add(blueprintId);
        const family = collectDescendantIds(blueprints, blueprintId);
        const cachedForFamily = cachedTasksRef.current.filter((t) => family.has(t.blueprint_id));
        if (cachedForFamily.length > 0) {
            startTransition(() =>
                setTasksByBlueprint((prev) =>
                    prev[blueprintId]
                        ? prev
                        : { ...prev, [blueprintId]: { tasks: cachedForFamily, page: 1, hasNext: false } },
                ),
            );
        }
        const revision = workspaceRevisionRef.current;
        ChainlistTimelineService.listWorkspaceTasks(blueprintId, filters.order, filters.year)
            .then((result) => {
                if (revision === workspaceRevisionRef.current) applyListedTasks(blueprintId, result);
            })
            .catch((error: unknown) => {
                if (revision !== workspaceRevisionRef.current) return;
                fetchedBlueprintIdsRef.current.delete(blueprintId);
                if (error instanceof WorkspaceUnavailableError) forgetBlueprint(blueprintId);
                enqueue({ message: failureMessage(error, 'Failed to load tasks') });
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selectedBlueprintId, isStoredBlueprintOffered, enqueue, reconnectTick, workspaceRevision]);

    const appliedFiltersRef = useRef({ order: filters.order, year: filters.year });
    const applySearchTasks = (
        ownerId: string | null,
        result: { tasks: WorkspaceTask[]; pagination: PaginationMeta },
    ) => {
        if (ownerIdRef.current !== ownerId) return;
        if (ownerId) void cacheWorkspaceTasks(ownerId, result.tasks);
        setSearchResults(toBucket(result));
    };

    useEffect(() => {
        const applied = appliedFiltersRef.current;
        if (applied.order === filters.order && applied.year === filters.year) return;
        appliedFiltersRef.current = { order: filters.order, year: filters.year };
        if (page !== 'CHAINLISTS' || !selectedBlueprintId || !fetchedBlueprintIdsRef.current.has(selectedBlueprintId))
            return;
        const blueprintId = selectedBlueprintId;
        if (searchQuery) {
            const ownerId = ownerIdRef.current;
            ChainlistTimelineService.searchWorkspaceTasks(blueprintId, searchQuery, filters.order, filters.year)
                .then((result) => applySearchTasks(ownerId, result))
                .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
            return;
        }
        ChainlistTimelineService.listWorkspaceTasks(blueprintId, filters.order, filters.year)
            .then((result) => applyListedTasks(blueprintId, result))
            .catch((error: unknown) => {
                if (error instanceof WorkspaceUnavailableError) forgetBlueprint(blueprintId);
                enqueue({ message: failureMessage(error, 'Failed to load tasks') });
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, filters.year]);

    useEffect(() => {
        if (
            !workspaceRevision ||
            page !== 'CHAINLISTS' ||
            !selectedBlueprintId ||
            !isStoredBlueprintOffered ||
            !searchQuery
        )
            return;
        const revision = workspaceRevisionRef.current;
        const ownerId = ownerIdRef.current;
        ChainlistTimelineService.searchWorkspaceTasks(selectedBlueprintId, searchQuery, filters.order, filters.year)
            .then((result) => {
                if (
                    revision === workspaceRevisionRef.current &&
                    searchQuery === searchQueryRef.current &&
                    selectedBlueprintId === searchBlueprintRef.current
                )
                    applySearchTasks(ownerId, result);
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workspaceRevision, page]);

    const searchTasks = (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => {
        if (!selectedBlueprintId) return;
        const trimmed = q.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        const ownerId = ownerIdRef.current;
        ChainlistTimelineService.searchWorkspaceTasks(selectedBlueprintId, trimmed, order, year)
            .then((result) => applySearchTasks(ownerId, result))
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
    };

    const loadMoreTasks = async () => {
        if (!selectedBlueprintId) return;
        const blueprintId = selectedBlueprintId;
        const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
        if (!bucket?.hasNext) return;
        const ownerId = ownerIdRef.current;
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
                tasks: mergeById(bucket.tasks, result.tasks),
                page: result.pagination.current_page,
                hasNext: result.pagination.has_next,
            };
            if (ownerIdRef.current !== ownerId) return;
            if (ownerId) void cacheWorkspaceTasks(ownerId, result.tasks);
            if (searchQuery) setSearchResults(merged);
            else {
                setTasksByBlueprint((prev) => ({ ...prev, [blueprintId]: merged }));
                if (ownerId)
                    primeFileCache(
                        result.tasks.flatMap((t) => collectTaskFileUrls(t.attachments)),
                        ownerId,
                    );
            }
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more tasks') });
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

    const dropTasks = (matches: (task: WorkspaceTask) => boolean, cachedIds?: string[]) => {
        const removedIds = new Set<string>();
        setTasksByBlueprint((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const rootId of Object.keys(next)) {
                const bucket = next[rootId];
                const filteredTasks = bucket.tasks.filter((task) => {
                    if (!matches(task)) return true;
                    removedIds.add(task.id);
                    return false;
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
            const filteredTasks = prev.tasks.filter((task) => !matches(task));
            return filteredTasks.length !== prev.tasks.length ? { ...prev, tasks: filteredTasks } : prev;
        });
        const ids = cachedIds ?? [...removedIds];
        if (ownerIdRef.current && ids.length > 0) void removeCachedWorkspaceTasks(ownerIdRef.current, ids);
    };

    const invalidateWorkspace = (blueprintId: string) => {
        const selectedId = searchBlueprintRef.current;
        const confirmed = blueprintsRef.current;
        for (const rootId of fetchedBlueprintIdsRef.current) {
            if (collectDescendantIds(confirmed, rootId).has(blueprintId)) {
                fetchedBlueprintIdsRef.current.delete(rootId);
            }
        }
        if (selectedId && collectDescendantIds(confirmed, selectedId).has(blueprintId)) {
            workspaceRevisionRef.current += 1;
            setWorkspaceRevision(workspaceRevisionRef.current);
        }
    };

    useSocketEvents(
        {
            'chainlists:timeline:task:resolve': ({ tasks }) => {
                const chooserIds = new Set(
                    [...Object.values(tasksByBlueprint), ...(searchResults ? [searchResults] : [])]
                        .flatMap(({ tasks }) => tasks)
                        .filter((task) => task.can_choose_doer ?? task.planned_at === null)
                        .map((task) => task.id),
                );
                const resolvedTaskIds = new Set(
                    tasks
                        .filter((t) => {
                            if (t.resolution !== null) return true;
                            if (chooserIds.has(t.id)) return false;
                            if (t.planned_at === null) return true;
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

                dropTasks((task) => resolvedTaskIds.has(task.id), [...resolvedTaskIds]);

                const stillActiveById = new Map(tasks.filter((t) => !resolvedTaskIds.has(t.id)).map((t) => [t.id, t]));
                if (stillActiveById.size > 0) {
                    patchTasks(
                        (task) => stillActiveById.has(task.id),
                        (task) => {
                            const update = stillActiveById.get(task.id)!;
                            return {
                                ...task,
                                planned_at: update.planned_at,
                                chosen_doer_id: update.chosen_doer_id,
                                can_choose_doer: chooserIds.has(task.id),
                                remarks: update.remarks,
                                attachments: update.attachments,
                            };
                        },
                    );
                }
            },
            'chainlists:timeline:row:modify': ({ row }) => {
                const activeIds = new Set(
                    row.points.filter((point) => point.resolution === null).map((point) => point.id),
                );
                dropTasks((task) => task.row_id === row.id && !activeIds.has(task.id));
                patchTasks(
                    (task) => task.row_id === row.id,
                    (task) => ({ ...task, form_data: row.form_data }),
                );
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
                    chosen_doer_id: task.chosen_doer_id,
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
                dropTasks((task) => task.row_id === id);
            },
            'pipelines:project:remove': ({ id }) => {
                dropTasks((task) => task.project_id === id);
            },
            'pipelines:step:modify': ({ blueprint_id }) => invalidateWorkspace(blueprint_id),
            'pipelines:step:remove': ({ blueprint_id, id }) => {
                dropTasks((task) => task.step_id === id);
                invalidateWorkspace(blueprint_id);
            },
            'pipelines:project:modify': ({ project }) => {
                const previous = projects.find((item) => item.id === project.id);
                if (previous?.doer_mode !== project.doer_mode || !jsonEqual(previous?.doer_list, project.doer_list)) {
                    invalidateWorkspace(project.blueprint.id);
                }
            },
        },
        [blueprints, projects, employeeId, tasksByBlueprint, searchResults],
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
    const removedFiles = useRemovedFiles();
    const removedRows = useRemovedRows();
    const tasks = useMemo(() => {
        if (!isStoredBlueprintOffered) return EMPTY_TASKS;
        const blueprintById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
        const projectById = new Map(projects.map((project) => [project.id, project]));
        const family =
            selectedBlueprintId && blueprintById.has(selectedBlueprintId)
                ? collectDescendantIds(blueprints, selectedBlueprintId)
                : null;
        const liveTasks = selectedBlueprintId
            ? (tasksByBlueprint[selectedBlueprintId]?.tasks ?? EMPTY_TASKS)
            : EMPTY_TASKS;
        const searchMatchIds = searchQuery ? new Set(activeBucket?.tasks.map((task) => task.id)) : null;
        const listed =
            searchQuery && activeBucket
                ? mergeById(liveTasks, activeBucket.tasks)
                : (activeBucket?.tasks ?? EMPTY_TASKS);
        const shown = listed.flatMap((task) => {
            if (
                removedRows.has(task.row_id) ||
                (filters.year &&
                    task.planned_at !== null &&
                    new Date(task.planned_at).getUTCFullYear() !== filters.year) ||
                (family && !family.has(task.blueprint_id)) ||
                ((hasFreshBlueprints || pendingIds.has(task.project_id)) && !projectById.has(task.project_id)) ||
                (pendingIds.has(task.blueprint_id) && !blueprintById.has(task.blueprint_id))
            )
                return [];

            const blueprint = blueprintById.get(task.blueprint_id);
            const project = projectById.get(task.project_id);
            if (project?.doer_mode === 'WHITELIST' && !project.doer_list?.includes(employeeId ?? '')) return [];
            if (project?.doer_mode === 'BLACKLIST' && project.doer_list?.includes(employeeId ?? '')) return [];
            const step = blueprint?.steps.find((item) => item.id === task.step_id);
            if (
                (!step && (pendingIds.has(task.step_id) || (hasFreshBlueprints && blueprint))) ||
                (step?.setting_utility_mode && !task.can_choose_doer)
            )
                return [];
            const preview = {
                ...task,
                blueprint_name: blueprint?.name ?? task.blueprint_name,
                project_name: project?.name ?? task.project_name,
                step_name: step?.name ?? task.step_name,
                duration: step?.duration ?? task.duration,
                setting_file_upload: step?.setting_file_upload ?? task.setting_file_upload,
                setting_remarks: step?.setting_remarks ?? task.setting_remarks,
                setting_record_location: step?.setting_record_location ?? task.setting_record_location,
            };
            const searchFieldsChanged =
                preview.blueprint_name !== task.blueprint_name ||
                preview.project_name !== task.project_name ||
                preview.step_name !== task.step_name ||
                preview.duration !== task.duration ||
                preview.setting_file_upload !== task.setting_file_upload;
            return !searchQuery ||
                (!searchFieldsChanged && searchMatchIds?.has(task.id)) ||
                matchesWorkspaceSearch(preview, searchQuery.toLowerCase())
                ? [preview]
                : [];
        });
        return withoutRemovedTaskFiles(sortWorkspaceTasks(shown, filters.order), removedFiles);
    }, [
        activeBucket,
        blueprints,
        projects,
        pendingIds,
        employeeId,
        hasFreshBlueprints,
        isStoredBlueprintOffered,
        filters.order,
        filters.year,
        removedRows,
        removedFiles,
        searchQuery,
        selectedBlueprintId,
        tasksByBlueprint,
    ]);
    const tasksHasNextPage = activeBucket?.hasNext ?? false;

    const updateBucket = useCallback(
        (blueprintId: string, inSearch: string, apply: (bucket: TasksBucket) => TasksBucket) => {
            setTasksByBlueprint((prev) =>
                prev[blueprintId] ? { ...prev, [blueprintId]: apply(prev[blueprintId]) } : prev,
            );
            if (inSearch && searchQueryRef.current === inSearch && searchBlueprintRef.current === blueprintId)
                setSearchResults((prev) => (prev ? apply(prev) : prev));
        },
        [],
    );

    const patchActiveTask = useCallback(
        (blueprintId: string, taskId: string, patch: (task: WorkspaceTask) => WorkspaceTask) => {
            let updatedTask: WorkspaceTask | undefined;
            updateBucket(blueprintId, searchQuery, (bucket) => ({
                ...bucket,
                tasks: bucket.tasks.map((t) => {
                    if (t.id !== taskId) return t;
                    updatedTask = patch(t);
                    return updatedTask;
                }),
            }));
            if (ownerIdRef.current && updatedTask) void cacheWorkspaceTask(ownerIdRef.current, updatedTask);
        },
        [searchQuery, updateBucket],
    );

    const removeTaskWithUndo = useCallback(
        (blueprintId: string, task: WorkspaceTask, commit: () => Promise<unknown>, fallback: string) => {
            const removeTask = (b: TasksBucket) => ({ ...b, tasks: b.tasks.filter((t) => t.id !== task.id) });
            const restoreTask = (b: TasksBucket) =>
                b.tasks.some((t) => t.id === task.id) ? b : { ...b, tasks: [task, ...b.tasks] };
            const restore = () => {
                updateBucket(blueprintId, searchQuery, restoreTask);
                if (ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
            };

            updateBucket(blueprintId, searchQuery, removeTask);
            if (ownerIdRef.current) void removeCachedWorkspaceTask(ownerIdRef.current, task.id);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () =>
                    commit().then(
                        () => {},
                        (error: unknown) => {
                            restore();
                            enqueue({ message: failureMessage(error, fallback), immediate: true });
                        },
                    ),
                onUndo: restore,
            });
        },
        [searchQuery, enqueue, updateBucket],
    );

    const resolveTask = useCallback(
        async (taskId: string, resolution: PointResolution) => {
            if (!selectedBlueprintId) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const task = bucket?.tasks.find((t) => t.id === taskId);
            if (!task) return;

            let lat: number | undefined;
            let lng: number | undefined;
            const step = blueprintsRef.current
                .find((blueprint) => blueprint.id === task.blueprint_id)
                ?.steps.find((item) => item.id === task.step_id);
            if (step?.setting_record_location ?? task.setting_record_location) {
                try {
                    const coords = await getCurrentCoordinates();
                    lat = coords.lat;
                    lng = coords.lng;
                } catch (error) {
                    enqueue({ message: failureMessage(error, 'Failed to get your location') });
                    return;
                }
            }

            removeTaskWithUndo(
                blueprintId,
                task,
                () => ChainlistService.resolveTask(task.project_id, taskId, resolution, lat, lng),
                'Failed to resolve step',
            );
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue, removeTaskWithUndo],
    );

    const chooseDoer = useCallback(
        (taskId: string, doerChoice: DoerChoice) => {
            if (!selectedBlueprintId || pendingDoerChoices.has(taskId)) return;
            const blueprintId = selectedBlueprintId;
            const bucket = searchQuery ? searchResults : tasksByBlueprint[blueprintId];
            const task = bucket?.tasks.find((t) => t.id === taskId);
            if (!task || !(task.can_choose_doer ?? task.planned_at === null)) return;

            const commit = () => ChainlistService.chooseTaskDoer(task.project_id, taskId, doerChoice);
            if (doerChoice.choice === 'SKIP') {
                removeTaskWithUndo(blueprintId, task, commit, 'Failed to skip step');
                return;
            }

            setPendingDoerChoices((previous) => new Map(previous).set(taskId, doerChoice));
            enqueue({
                message: doerChoice.choice === 'EVERYONE' ? 'Doers will be assigned' : 'Doer will be assigned',
                undo: true,
                onUndo: () => finishDoerChoice(taskId),
                onCommit: async () => {
                    try {
                        const { tasks } = await commit();
                        const updated = tasks.find((item) => item.id === taskId);
                        if (updated?.resolution === null) {
                            patchActiveTask(blueprintId, taskId, (current) => ({
                                ...current,
                                planned_at: updated.planned_at,
                                chosen_doer_id: updated.chosen_doer_id,
                                can_choose_doer: true,
                            }));
                        }
                    } catch (error) {
                        enqueue({ message: failureMessage(error, 'Failed to assign doer'), immediate: true });
                    } finally {
                        finishDoerChoice(taskId);
                    }
                },
            });
        },
        [
            selectedBlueprintId,
            searchQuery,
            tasksByBlueprint,
            searchResults,
            removeTaskWithUndo,
            pendingDoerChoices,
            finishDoerChoice,
            enqueue,
            patchActiveTask,
        ],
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
                patchActiveTask(blueprintId, taskId, (t) => ({ ...t, attachments: task.attachments }));
            } catch (error) {
                enqueue({ message: failureMessage(error, 'Failed to upload files') });
            }
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue, patchActiveTask],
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
                patchActiveTask(blueprintId, taskId, (t) => ({ ...t, remarks: task.remarks }));
            } catch (error) {
                enqueue({ message: failureMessage(error, 'Failed to save remarks') });
            }
        },
        [selectedBlueprintId, searchQuery, tasksByBlueprint, searchResults, enqueue, patchActiveTask],
    );

    const removeRow = useCallback(
        (rowId: string) => {
            const task = tasks.find((t) => t.row_id === rowId);
            if (!task) return;
            queueRowRemoval({
                rowId,
                row: { blueprintId: task.blueprint_id, serialNumber: task.serial_number, formData: task.form_data },
                remove: () => ChainlistTimelineService.removeRow(task.project_id, rowId),
                enqueue,
            });
        },
        [tasks, enqueue],
    );

    const deleteTaskAttachment = useCallback(
        (taskId: string, url: string) => {
            const task = tasks.find((t) => t.id === taskId);
            const target = task?.attachments.find(
                (a): a is Extract<TaskAttachment, { type: 'photo' | 'document' }> =>
                    a.type !== 'location' && a.url === url,
            );
            if (!task || !target) return;
            queueFileRemoval({
                url,
                type: target.type,
                remove: () =>
                    ChainlistService.removeTaskAttachment(
                        task.project_id,
                        taskId,
                        target.type,
                        url,
                        ownerIdRef.current,
                    ),
                enqueue,
            });
        },
        [tasks, enqueue],
    );

    const deleteFormPhoto = useCallback(
        (rowId: string, type: 'photo' | 'document', url: string) => {
            const task = tasks.find((t) => t.row_id === rowId);
            const formFieldType = type === 'document' ? 'documents' : 'photos';
            const field = task?.form_data.find((f) => f.type === formFieldType);
            if (!task || !Array.isArray(field?.data) || !field.data.includes(url)) return;
            queueFileRemoval({
                url,
                type,
                remove: () =>
                    ChainlistService.removeRowAttachment(task.project_id, rowId, type, url, ownerIdRef.current),
                enqueue,
            });
        },
        [tasks, enqueue],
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
        pendingDoerChoices,
        deleteTaskAttachment,
        deleteFormPhoto,
        removeRow,
    };
}
