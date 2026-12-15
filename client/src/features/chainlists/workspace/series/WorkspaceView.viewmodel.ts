import { chainlistAttachmentUrl } from 'utils/attachmentUrl';
import {
    beginChainlistAction,
    useFormSubmissionPreviews,
    usePipelineRepeatPreviews,
} from 'features/chainlists/shared/utility/pendingPipelineChanges';
import {
    nextPreviewSerial,
    previewFormRow,
    previewRepeatingRow,
} from 'features/chainlists/shared/utility/repeatPreview';
import { projectExcludesEmployee } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { SearchFilters } from 'providers/LayoutProvider';
import { mergeById, jsonEqual, replaceByIdStable } from 'utils/pagination';
import type { PaginationMeta } from 'utils/pagination';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useAuthContext } from 'providers/AuthProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { ChainlistTimelineService } from 'features/chainlists/shared/service/ChainlistTimelineService';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { enqueueStepEdit } from 'features/chainlists/shared/utility/undoStepEdit';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { collectTaskFileUrls, primeFileCache } from 'features/chainlists/shared/utility/attachmentCache';
import { queueFileRemoval } from 'features/chainlists/shared/utility/removedFiles';
import { queueRowRemoval } from 'features/chainlists/shared/utility/removedRows';
import { useRemovedFiles } from 'features/chainlists/shared/hooks/useRemovedFiles';
import { isTemporaryRowId } from 'features/chainlists/shared/utility/removedRows';
import { useRemovedRows } from 'features/chainlists/shared/hooks/useRemovedRows';
import { getCurrentCoordinates } from 'utils/geolocation';
import type { DoerChoice, PointResolution, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import {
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
    patchCachedWorkspaceTask,
    reconcileCachedWorkspaceTasks,
} from './WorkspaceView.cache';
import type { WorkspaceTask } from './WorkspaceView.types';
import { ApiEndpoint, failureMessage } from 'services/apiClient';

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

const includeTemporaryTasks = (tasks: WorkspaceTask[], previous: TasksBucket | null) =>
    mergeById(previous?.tasks.filter((task) => isTemporaryRowId(task.row_id)) ?? [], tasks);

interface WorkspaceViewModelInput {
    blueprints: ChainlistBlueprintData[];
    projects: ChainlistProjectData[];
    pendingIds: Set<string>;
    hasFreshBlueprints: boolean;
    filters: SearchFilters;
}

export function useWorkspaceViewModel({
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
    const { getEmployeeById } = useEmployeeContext();
    const [list, setList] = useState<TasksBucket | null>(null);
    const [optimisticResolutions, setOptimisticResolutions] = useState<ReadonlySet<string>>(() => new Set());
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
    const searchQueryRef = useRef(searchQuery);
    const pageRequest = useRef<symbol | null>(null);
    const searchRequest = useRef<symbol | null>(null);
    const listRequest = useRef<symbol | null>(null);
    const listArrivals = useRef<Map<string, WorkspaceTask> | null>(null);
    const searchArrivals = useRef<Map<string, WorkspaceTask> | null>(null);

    const ownerIdRef = useRef(employeeId);
    useEffect(() => {
        ownerIdRef.current = employeeId;
    }, [employeeId]);
    const blueprintsRef = useRef(blueprints);
    useEffect(() => {
        blueprintsRef.current = blueprints;
    }, [blueprints]);

    useEffect(() => {
        if (!employeeId) return;
        let cancelled = false;
        void getCachedWorkspaceTasks(employeeId).then((tasks) => {
            if (!cancelled && tasks.length) setList((previous) => previous ?? { tasks, page: 1, hasNext: false });
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        if (page !== 'CHAINLISTS' || !employeeId) return;
        const request = Symbol();
        listRequest.current = request;
        const arrivals = new Map<string, WorkspaceTask>();
        listArrivals.current = arrivals;
        void ChainlistTimelineService.listWorkspaceTasks(filters.order)
            .then((result) => {
                if (listRequest.current !== request || ownerIdRef.current !== employeeId) return;
                const tasks = mergeById(result.tasks, [...arrivals.values()]);
                startTransition(() =>
                    setList((previous) => ({
                        ...toBucket(result),
                        tasks: replaceByIdStable(
                            previous?.tasks ?? EMPTY_TASKS,
                            includeTemporaryTasks(tasks, previous),
                            jsonEqual,
                        ),
                    })),
                );
                const confirmed = tasks.filter((task) => !isTemporaryRowId(task.row_id));
                if (result.pagination.has_next) void cacheWorkspaceTasks(employeeId, confirmed);
                else void reconcileCachedWorkspaceTasks(employeeId, confirmed);
                primeFileCache(
                    confirmed.flatMap((task) => collectTaskFileUrls(task.project_id, task.attachments)),
                    employeeId,
                );
            })
            .catch((error) => {
                if (listRequest.current === request)
                    enqueue({ message: failureMessage(error, 'Failed to load tasks') });
            })
            .finally(() => {
                if (listArrivals.current === arrivals) listArrivals.current = null;
            });
        return () => {
            if (listRequest.current === request) listRequest.current = null;
        };
    }, [page, employeeId, filters.order, reconnectTick, workspaceRevision, enqueue]);

    const loadSearch = useCallback(
        (query: string, order: SearchFilters['order']) => {
            const request = Symbol();
            searchRequest.current = request;
            const arrivals = new Map<string, WorkspaceTask>();
            searchArrivals.current = arrivals;
            void ChainlistTimelineService.searchWorkspaceTasks(query, order)
                .then((result) => {
                    if (searchRequest.current === request) {
                        setSearchResults((previous) => ({
                            ...toBucket(result),
                            tasks: includeTemporaryTasks(mergeById(result.tasks, [...arrivals.values()]), previous),
                        }));
                    }
                })
                .catch((error) => {
                    if (searchRequest.current === request)
                        enqueue({ message: failureMessage(error, 'Search request failed') });
                })
                .finally(() => {
                    if (searchArrivals.current === arrivals) searchArrivals.current = null;
                });
        },
        [enqueue],
    );

    useEffect(() => {
        if (page === 'CHAINLISTS' && searchQueryRef.current) loadSearch(searchQueryRef.current, filters.order);
    }, [filters.order, reconnectTick, workspaceRevision, page, loadSearch]);

    const searchTasks = (q: string, order: SearchFilters['order']) => {
        const trimmed = q.trim();
        searchQueryRef.current = trimmed;
        searchRequest.current = null;
        searchArrivals.current = null;
        pageRequest.current = null;
        setSearchQuery(trimmed);
        setSearchResults(null);
        if (trimmed) loadSearch(trimmed, order);
    };

    const activeBucket = searchQuery ? searchResults : list;
    const loadMoreTasks = async () => {
        if (!activeBucket?.hasNext || pageRequest.current) return;
        const ownerId = ownerIdRef.current;
        const request = Symbol();
        const parent = searchQuery ? searchRequest.current : listRequest.current;
        const nextPage = activeBucket.page + 1;
        pageRequest.current = request;
        try {
            const result = searchQuery
                ? await ChainlistTimelineService.searchMoreWorkspaceTasks(searchQuery, nextPage, filters.order)
                : await ChainlistTimelineService.listMoreWorkspaceTasks(nextPage, filters.order);
            if (
                pageRequest.current !== request ||
                ownerIdRef.current !== ownerId ||
                parent !== (searchQuery ? searchRequest.current : listRequest.current)
            )
                return;
            const append = (current: TasksBucket | null) =>
                current && {
                    ...toBucket(result),
                    tasks: mergeById(current.tasks, result.tasks),
                };
            if (searchQuery) setSearchResults(append);
            else {
                setList(append);
                if (ownerId) {
                    void cacheWorkspaceTasks(ownerId, result.tasks);
                    primeFileCache(
                        result.tasks.flatMap((task) => collectTaskFileUrls(task.project_id, task.attachments)),
                        ownerId,
                    );
                }
            }
        } catch (error) {
            if (pageRequest.current === request)
                enqueue({ message: failureMessage(error, 'Failed to load more tasks') });
        } finally {
            if (pageRequest.current === request) pageRequest.current = null;
        }
    };

    const patchTasks = (matches: (task: WorkspaceTask) => boolean, patch: (task: WorkspaceTask) => WorkspaceTask) => {
        const apply = (bucket: TasksBucket | null) =>
            bucket && { ...bucket, tasks: bucket.tasks.map((task) => (matches(task) ? patch(task) : task)) };
        setList(apply);
        setSearchResults(apply);
        const ownerId = ownerIdRef.current;
        if (ownerId)
            void getCachedWorkspaceTasks(ownerId).then((tasks) => {
                for (const task of tasks)
                    if (matches(task)) void patchCachedWorkspaceTask(ownerId, task.id, patch(task));
            });
    };

    const dropTasks = (matches: (task: WorkspaceTask) => boolean, cachedIds?: string[]) => {
        const remove = (bucket: TasksBucket | null) =>
            bucket && { ...bucket, tasks: bucket.tasks.filter((task) => !matches(task)) };
        setList(remove);
        setSearchResults(remove);
        for (const arrivals of [listArrivals.current, searchArrivals.current]) {
            for (const [id, task] of arrivals ?? []) if (matches(task)) arrivals?.delete(id);
        }
        const ownerId = ownerIdRef.current;
        if (!ownerId) return;
        if (cachedIds) void removeCachedWorkspaceTasks(ownerId, cachedIds);
        else
            void getCachedWorkspaceTasks(ownerId).then((tasks) => {
                void removeCachedWorkspaceTasks(
                    ownerId,
                    tasks.filter(matches).map(({ id }) => id),
                );
            });
    };

    const searchPeopleFields = useCallback(
        (task: WorkspaceTask, configuredDoers: string[] = []) =>
            (task.chosen_doer_id ? [task.chosen_doer_id] : configuredDoers).flatMap((id) => {
                const employee = getEmployeeById(id);
                return employee ? [employee.name, employee.designation, employee.department] : [];
            }),
        [getEmployeeById],
    );

    const invalidateWorkspace = () => {
        listRequest.current = null;
        searchRequest.current = null;
        pageRequest.current = null;
        workspaceRevisionRef.current += 1;
        setWorkspaceRevision(workspaceRevisionRef.current);
    };

    useSocketEvents(
        {
            'chainlists:timeline:task:resolve': ({ tasks, optimistic }) => {
                setOptimisticResolutions((previous) => {
                    const next = new Set(previous);
                    for (const task of tasks) {
                        if (optimistic && task.resolution) next.add(task.id);
                        else next.delete(task.id);
                    }
                    return next;
                });
                if (optimistic) return;
                const chooserIds = new Set(
                    [...(list ? [list] : []), ...(searchResults ? [searchResults] : [])]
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

                invalidateWorkspace();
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
                invalidateWorkspace();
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
                if (!employeeId) return;
                const temporary = isTemporaryRowId(task.row_id);
                const blueprint = blueprints.find((item) => item.id === task.blueprint_id);
                if (
                    temporary &&
                    !isEligibleForNewTask(blueprint, task.step_id, task.chosen_doer_id, task.planned_at, employeeId)
                )
                    return;

                const upsert = (bucket: TasksBucket | null) =>
                    bucket && { ...bucket, tasks: mergeById(bucket.tasks, [task]) };
                listArrivals.current?.set(task.id, task);
                setList(upsert);
                const query = searchQueryRef.current;
                const step = blueprint?.steps.find(({ id }) => id === task.step_id);
                if (query && matchesWorkspaceSearch(task, query, searchPeopleFields(task, step?.doer_ids))) {
                    searchArrivals.current?.set(task.id, task);
                    setSearchResults(upsert);
                }

                if (!temporary) {
                    void cacheWorkspaceTask(employeeId, task);
                    primeFileCache(collectTaskFileUrls(task.project_id, task.attachments), employeeId);
                    if ((!list && !listArrivals.current) || (query && !searchResults && !searchArrivals.current)) {
                        invalidateWorkspace();
                    }
                }
            },
            'chainlists:reconcile': ({ endpoint, params, status }) => {
                const { rowId, taskId } = params ?? {};
                if (rowId && endpoint === ApiEndpoint.chainlist.timelineRowRemove && status === 204) {
                    dropTasks((task) => task.row_id === rowId);
                }
                if (taskId) {
                    setOptimisticResolutions((previous) => {
                        if (!previous.has(taskId)) return previous;
                        const next = new Set(previous);
                        next.delete(taskId);
                        return next;
                    });
                }
                invalidateWorkspace();
            },
            'chainlists:timeline:row:remove': ({ id }) => {
                dropTasks((task) => task.row_id === id);
            },
            'chainlists:project:access:revoked': ({ id }) => {
                invalidateWorkspace();
                dropTasks((task) => task.project_id === id);
            },
            'chainlists:project:access:granted': invalidateWorkspace,
            'chainlists:project:remove': ({ id }) => {
                invalidateWorkspace();
                dropTasks((task) => task.project_id === id);
            },
            'pipelines:step:create': invalidateWorkspace,
            'pipelines:step:modify': invalidateWorkspace,
            'pipelines:step:remove': ({ id }) => {
                dropTasks((task) => task.step_id === id);
                invalidateWorkspace();
            },
            'chainlists:project:modify': invalidateWorkspace,
        },
        [blueprints, projects, employeeId, getEmployeeById, list, searchResults],
    );

    const removedFiles = useRemovedFiles();
    const removedRows = useRemovedRows();
    const repeatPreviews = usePipelineRepeatPreviews(employeeId);
    const formPreviews = useFormSubmissionPreviews(employeeId);
    const tasks = useMemo(() => {
        const blueprintById = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
        const projectById = new Map(projects.map((project) => [project.id, project]));
        const previews = [
            ...repeatPreviews.map((repeat) => ({
                projectId: repeat.project.id,
                blueprintId: repeat.blueprint.id,
                plannedAt: repeat.starts_at,
                build: (blueprint: ChainlistBlueprintData, serial: number) =>
                    previewRepeatingRow(repeat, blueprint, serial),
            })),
            ...formPreviews.map((preview) => ({
                projectId: preview.projectId,
                blueprintId: preview.blueprintId,
                plannedAt: preview.createdAt,
                build: (blueprint: ChainlistBlueprintData, serial: number) =>
                    previewFormRow(preview.id, preview.createdAt, preview.items, preview.form, blueprint, serial),
            })),
        ];
        const nextSerials = new Map<string, number>();
        const temporary = previews.flatMap(({ projectId, blueprintId, plannedAt, build }): WorkspaceTask[] => {
            const project = projectById.get(projectId);
            const blueprint = blueprintById.get(blueprintId);
            const step = blueprint?.steps[0];
            if (
                !project ||
                !blueprint ||
                !step ||
                step.type !== 'STEP' ||
                step.setting_utility_mode ||
                !employeeId ||
                !step.doer_ids?.includes(employeeId) ||
                projectExcludesEmployee(project, employeeId)
            )
                return [];
            const key = `${project.id}:${blueprint.id}`;
            const serial =
                nextSerials.get(key) ??
                nextPreviewSerial(
                    project,
                    (list?.tasks ?? EMPTY_TASKS).filter(
                        (item) => item.project_id === project.id && item.blueprint_id === blueprint.id,
                    ),
                    blueprint.id,
                );
            const row = build(blueprint, serial);
            nextSerials.set(key, serial + 1);
            const task = {
                id: row.points[0].id,
                step_id: step.id,
                step_name: step.name,
                planned_at: new Date(new Date(plannedAt).getTime() + step.duration * 60000).toISOString(),
                duration: step.duration,
                setting_file_upload: step.setting_file_upload,
                setting_remarks: step.setting_remarks,
                setting_record_location: step.setting_record_location,
                attachments: [],
                remarks: null,
                row_id: row.id,
                serial_number: row.serial_number,
                form_data: row.form_data,
                row_created_at: row.created_at,
                project_id: project.id,
                project_name: project.name,
                blueprint_id: blueprint.id,
                blueprint_name: blueprint.name,
            };
            const people = searchPeopleFields(task, step.doer_ids);
            return !searchQuery || matchesWorkspaceSearch(task, searchQuery, people) ? [task] : [];
        });
        const listed = [...(activeBucket?.tasks ?? EMPTY_TASKS), ...temporary];
        const shown = listed.flatMap((task) => {
            if (
                removedRows.has(task.row_id) ||
                optimisticResolutions.has(task.id) ||
                ((hasFreshBlueprints || pendingIds.has(task.project_id)) && !projectById.has(task.project_id)) ||
                (pendingIds.has(task.blueprint_id) && !blueprintById.has(task.blueprint_id))
            )
                return [];

            const blueprint = blueprintById.get(task.blueprint_id);
            const project = projectById.get(task.project_id);
            if (project && projectExcludesEmployee(project, employeeId)) return [];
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
                !searchFieldsChanged ||
                matchesWorkspaceSearch(preview, searchQuery, searchPeopleFields(task, step?.doer_ids))
                ? [preview]
                : [];
        });
        return withoutRemovedTaskFiles(sortWorkspaceTasks(shown, filters.order), removedFiles);
    }, [
        activeBucket,
        list,
        repeatPreviews,
        formPreviews,
        searchPeopleFields,
        blueprints,
        projects,
        pendingIds,
        employeeId,
        hasFreshBlueprints,
        filters.order,
        removedRows,
        optimisticResolutions,
        removedFiles,
        searchQuery,
    ]);
    const tasksHasNextPage = activeBucket?.hasNext ?? false;

    const updateBucket = useCallback((inSearch: string, apply: (bucket: TasksBucket) => TasksBucket) => {
        setList((current) => (current ? apply(current) : current));
        if (inSearch && searchQueryRef.current === inSearch)
            setSearchResults((current) => (current ? apply(current) : current));
    }, []);

    const patchActiveTask = useCallback(
        (taskId: string, changes: Partial<WorkspaceTask>, persist = true, expectedRemarks?: string | null) => {
            updateBucket(searchQuery, (bucket) => ({
                ...bucket,
                tasks: bucket.tasks.map((task) =>
                    task.id === taskId && (expectedRemarks === undefined || task.remarks === expectedRemarks)
                        ? { ...task, ...changes }
                        : task,
                ),
            }));
            if (persist && ownerIdRef.current) void patchCachedWorkspaceTask(ownerIdRef.current, taskId, changes);
        },
        [searchQuery, updateBucket],
    );

    const removeTaskWithUndo = useCallback(
        (task: WorkspaceTask, commit: () => Promise<unknown>, fallback: string) => {
            const release = beginChainlistAction(ownerIdRef.current, task.id);
            if (!release) return;
            const removeTask = (b: TasksBucket) => ({ ...b, tasks: b.tasks.filter((t) => t.id !== task.id) });
            const restoreTask = (b: TasksBucket) =>
                b.tasks.some((t) => t.id === task.id) ? b : { ...b, tasks: [task, ...b.tasks] };
            const restore = () => {
                updateBucket(searchQuery, restoreTask);
                if (!searchQuery && ownerIdRef.current) void cacheWorkspaceTask(ownerIdRef.current, task);
            };

            updateBucket(searchQuery, removeTask);
            if (ownerIdRef.current) void removeCachedWorkspaceTask(ownerIdRef.current, task.id);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () =>
                    commit()
                        .then(
                            () => {},
                            (error: unknown) => {
                                restore();
                                enqueue({ message: failureMessage(error, fallback), immediate: true });
                            },
                        )
                        .finally(release),
                onUndo: () => {
                    restore();
                    release();
                },
            });
        },
        [searchQuery, enqueue, updateBucket],
    );

    const resolveTask = useCallback(
        async (taskId: string, resolution: PointResolution) => {
            const bucket = activeBucket;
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
                task,
                () => ChainlistService.resolveTask(task.project_id, taskId, resolution, lat, lng),
                'Failed to resolve step',
            );
        },
        [activeBucket, enqueue, removeTaskWithUndo],
    );

    const chooseDoer = useCallback(
        (taskId: string, doerChoice: DoerChoice) => {
            if (pendingDoerChoices.has(taskId)) return;
            const bucket = activeBucket;
            const task = bucket?.tasks.find((t) => t.id === taskId);
            if (!task || !(task.can_choose_doer ?? task.planned_at === null)) return;

            const commit = () => ChainlistService.chooseTaskDoer(task.project_id, taskId, doerChoice);
            if (doerChoice.choice === 'SKIP') {
                removeTaskWithUndo(task, commit, 'Failed to skip step');
                return;
            }

            const release = beginChainlistAction(ownerIdRef.current, task.id);
            if (!release) return;
            setPendingDoerChoices((previous) => new Map(previous).set(taskId, doerChoice));
            enqueue({
                message: doerChoice.choice === 'EVERYONE' ? 'Doers will be assigned' : 'Doer will be assigned',
                undo: true,
                onUndo: () => {
                    finishDoerChoice(taskId);
                    release();
                },
                onCommit: async () => {
                    try {
                        const result = await commit();
                        if (!result) return;
                        const { tasks } = result;
                        const updated = tasks.find((item) => item.id === taskId);
                        if (updated?.resolution === null) {
                            patchActiveTask(taskId, {
                                planned_at: updated.planned_at,
                                chosen_doer_id: updated.chosen_doer_id,
                                can_choose_doer: true,
                            });
                        }
                    } catch (error) {
                        enqueue({ message: failureMessage(error, 'Failed to assign doer'), immediate: true });
                    } finally {
                        finishDoerChoice(taskId);
                        release();
                    }
                },
            });
        },
        [activeBucket, removeTaskWithUndo, pendingDoerChoices, finishDoerChoice, enqueue, patchActiveTask],
    );

    const uploadTaskFiles = useCallback(
        async (taskId: string, files: File[]) => {
            const existing = activeBucket?.tasks.find((task) => task.id === taskId);
            if (!existing || files.length === 0) return;
            const ownerId = ownerIdRef.current;
            await enqueueStepEdit(
                enqueue,
                ownerId,
                taskId,
                'Files will be uploaded',
                async () => {
                    const task = await ChainlistService.uploadTaskFilesGrouped(
                        existing.project_id,
                        taskId,
                        files,
                        ownerId,
                    );
                    if (task) patchActiveTask(taskId, { attachments: task.attachments });
                },
                'Failed to upload files',
            );
        },
        [activeBucket, enqueue, patchActiveTask],
    );

    const saveRemarks = useCallback(
        (taskId: string, remarks: string, expectedRemarks: string) => {
            const existing = activeBucket?.tasks.find((task) => task.id === taskId);
            const next = remarks.trim() || null;
            if (!existing || next === existing.remarks) return;
            void enqueueStepEdit(
                enqueue,
                ownerIdRef.current,
                taskId,
                'Remarks will be updated',
                async () => {
                    const task = await ChainlistService.updateTaskRemarks(
                        existing.project_id,
                        taskId,
                        remarks,
                        expectedRemarks.trim() || null,
                    );
                    if (task) patchActiveTask(taskId, { remarks: task.remarks });
                },
                'Failed to save remarks',
                () => patchActiveTask(taskId, { remarks: existing.remarks }, false, next),
                () => patchActiveTask(taskId, { remarks: next }, false),
            );
        },
        [activeBucket, enqueue, patchActiveTask],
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
                ownerId: ownerIdRef.current,
                targetId: taskId,
                url: chainlistAttachmentUrl(task.project_id, 'steps', url),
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
                ownerId: ownerIdRef.current,
                targetId: rowId,
                url: chainlistAttachmentUrl(task.project_id, 'forms', url),
                type,
                remove: () =>
                    ChainlistService.removeFormAttachment(
                        task.project_id,
                        task.blueprint_id,
                        type,
                        url,
                        ownerIdRef.current,
                    ),
                enqueue,
            });
        },
        [tasks, enqueue],
    );

    return {
        persistExpansion: !searchQuery,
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
