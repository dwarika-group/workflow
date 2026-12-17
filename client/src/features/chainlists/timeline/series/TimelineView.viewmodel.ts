import { blueprintFileUrl, stepFileUrl } from 'utils/attachmentUrl';
import type { ChainlistFile } from 'utils/attachmentUrl';
import type { StagedFormFiles } from 'components/Dialog/FormSubmitDialog/FormSubmitDialog.types';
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
import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import {
    chainlistTimestampSearchFields,
    formResponseSearchFields,
    formLinkLabelSearchFields,
    serialSearchFields,
    stepSummarySearchFields,
} from '@shared/chainlist-search';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import {
    getCachedTimelineRows,
    cacheTimelineRows,
    cacheTimelineRow,
    patchCachedTimelinePoint,
    removeCachedTimelineRow,
    reconcileCachedTimelineRows,
} from './TimelineView.cache';
import type { CachedTimelineRow } from './TimelineView.cache';
import { useToastContext } from 'providers/ToastProvider';
import { usePreviewActions } from 'providers/PreviewProvider';
import { getLinkedRowProgress, rowFilesPreviewKey } from './ProjectTaskRow.model';
import { useHasWriteAccess } from 'providers/AuthProvider';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { useOpenFormSubmit } from 'components/Dialog/FormSubmitDialog/FormSubmitProvider.context';
import { socket } from 'services/socketClient';
import type { SocketChainlistTask, SocketChainlistTimelineRow, SocketWorkspaceTask } from 'services/socketClient';
import {
    ChainlistTimelineService,
    TimelineUnavailableError,
} from 'features/chainlists/shared/service/ChainlistTimelineService';
import { enqueueStepEdit } from 'features/chainlists/shared/utility/undoStepEdit';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { syncFileCache, primeFileCache } from 'features/chainlists/shared/utility/attachmentCache';
import { formDataHasFile, isSameChainlistFile } from 'features/chainlists/shared/utility/chainlistFiles';
import { queueFileRemoval } from 'features/chainlists/shared/utility/removedFiles';
import { queueRowRemoval } from 'features/chainlists/shared/utility/removedRows';
import { useRemovedFiles } from 'features/chainlists/shared/hooks/useRemovedFiles';
import { useRemovedRows } from 'features/chainlists/shared/hooks/useRemovedRows';
import { collectRowFileUrls } from 'features/chainlists/timeline/utility/rowAttachments';
import { mergeLinkFormData, negateFormFields } from 'features/chainlists/timeline/utility/formulaFields';
import { getCurrentPlace, type Place } from 'utils/geolocation';
import { insertTimelineRow, sortTimelineRows } from 'features/chainlists/timeline/utility/rowOrder';
import type { BlueprintRows, NewRowEvent, TaskPoint, TaskRow, TimelineViewModelInput } from './TimelineView.types';
import type {
    DoerChoice,
    PointResolution,
    RowFormField,
    RowFormFieldInput,
} from 'features/chainlists/shared/series/Task.types';
import { useTimelineSelection } from './useTimelineSelection';
import {
    effectiveStepDuration,
    estimateChosenDoerPlannedAt,
    withoutRemovedRowFiles,
    withoutRemovedRows,
} from './TimelineView.model';
import type { OfficeCalendarInput } from 'utils/officeCalendar';
import { mergeById } from 'utils/pagination';
import { ApiEndpoint, failureMessage } from 'services/apiClient';

interface RowsBucket {
    rows: TaskRow[];
    page: number;
    hasNext: boolean;
}

type BucketsByProject = Record<string, Record<string, RowsBucket>>;

const EMPTY_ROWS: TaskRow[] = [];

const toBucketMap = (blueprints: BlueprintRows[]): Record<string, RowsBucket> =>
    Object.fromEntries(
        blueprints.map((b) => [
            b.blueprint_id,
            { rows: b.rows, page: b.pagination.current_page, hasNext: b.pagination.has_next },
        ]),
    );

const applyRowUpsert = (
    prev: BucketsByProject,
    { project_id, blueprint_id, row }: NewRowEvent,
    order: 'NEWEST' | 'OLDEST',
): BucketsByProject => {
    const buckets = prev[project_id] ?? {};
    const bucket = buckets[blueprint_id] ?? { rows: [], page: 1, hasNext: false };
    const exists = bucket.rows.some((r) => r.id === row.id);
    const nextRows = exists
        ? bucket.rows.map((r) => (r.id === row.id ? row : r))
        : insertTimelineRow(bucket.rows, row, order);
    return { ...prev, [project_id]: { ...buckets, [blueprint_id]: { ...bucket, rows: nextRows } } };
};

const replaceTempRow = (
    prev: BucketsByProject,
    event: NewRowEvent,
    tempId: string,
    order: 'NEWEST' | 'OLDEST',
): BucketsByProject => {
    const { project_id, blueprint_id } = event;
    const buckets = prev[project_id] ?? {};
    const bucket = buckets[blueprint_id];
    if (!bucket) return applyRowUpsert(prev, event, order);
    const withoutTemp = { ...bucket, rows: bucket.rows.filter((r) => r.id !== tempId) };
    return applyRowUpsert({ ...prev, [project_id]: { ...buckets, [blueprint_id]: withoutTemp } }, event, order);
};

const applySearchRowUpsert = (
    prev: Record<string, RowsBucket>,
    blueprintId: string,
    row: TaskRow,
    query: string,
    order: TimelineViewModelInput['filters']['order'],
    contextFields: readonly unknown[],
): Record<string, RowsBucket> => {
    const bucket = prev[blueprintId];
    if (!bucket || !query) return prev;
    const matches = matchesSearchFields(searchKeywords(query), [
        ...serialSearchFields(row.serial_number),
        ...formResponseSearchFields(row.form_data),
        ...chainlistTimestampSearchFields(row.created_at, import.meta.env.VITE_TIMEZONE || 'UTC'),
        ...row.points.flatMap((point) => [
            ...chainlistTimestampSearchFields(point.planned_at, import.meta.env.VITE_TIMEZONE || 'UTC'),
            ...chainlistTimestampSearchFields(point.resolved_at, import.meta.env.VITE_TIMEZONE || 'UTC'),
            ...formResponseSearchFields(point.link_form_data),
            ...(point.link_serial_number == null ? [] : serialSearchFields(point.link_serial_number)),
            point.remarks,
            point.resolution === 'COMPLETED'
                ? ['Yes', 'Completed']
                : point.resolution === 'CANCELLED'
                  ? ['No', 'Cancelled']
                  : [],
            point.resolution === 'CANCELLED' && !point.planned_at ? 'Skipped' : undefined,
        ]),
        contextFields,
    ]);
    const exists = bucket.rows.some((r) => r.id === row.id);
    if (!matches) {
        return exists
            ? { ...prev, [blueprintId]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== row.id) } }
            : prev;
    }
    const nextRows = exists
        ? bucket.rows.map((r) => (r.id === row.id ? row : r))
        : insertTimelineRow(bucket.rows, row, order);
    return { ...prev, [blueprintId]: { ...bucket, rows: nextRows } };
};

export function useTimelineViewModel({
    initialProjectId,
    pendingIds,
    projects,
    blueprints,
    filters,
    currentEmployeeId,
    onTimelineUnavailable,
}: TimelineViewModelInput) {
    const { page } = useNavigationContext();
    const openFormSubmit = useOpenFormSubmit();
    const mountedRef = useRef(false);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);
    const hasWriteAccess = useHasWriteAccess('CHAINLISTS');
    const { enqueue } = useToastContext();
    const { rekey: rekeyPreview } = usePreviewActions();
    const removedFiles = useRemovedFiles();
    const { closedWeekdays, closedDates, leaveDates } = useCalendarContext();
    const { getEmployeeById } = useEmployeeContext();
    const searchContextFields = useCallback(
        (row: TaskRow, blueprintId: string, projectId: string) => {
            const blueprint = blueprints.find(({ id }) => id === blueprintId);
            const project = projects.find(({ id }) => id === projectId);
            return [
                blueprint?.name,
                project?.name,
                project?.blueprint.name,
                ...row.points.flatMap((point) => {
                    const step = blueprint?.steps.find(({ id }) => id === point.step_id);
                    const people = point.chosen_doer_id ? [point.chosen_doer_id] : (step?.doer_ids ?? []);
                    return [
                        ...(step ? stepSummarySearchFields(step) : []),
                        ...formLinkLabelSearchFields(step?.form_links),
                        ...people.flatMap((id) => {
                            const employee = getEmployeeById(id);
                            return employee ? [employee.name, employee.designation, employee.department] : [];
                        }),
                    ];
                }),
            ];
        },
        [blueprints, getEmployeeById, projects],
    );
    const officeCalendar = useMemo<OfficeCalendarInput>(
        () => ({ closedWeekdays, closedDates, leaveDates }),
        [closedWeekdays, closedDates, leaveDates],
    );

    const {
        dialogOpen,
        openDialog,
        closeDialog,
        selectedProjectId,
        selectedProjectIdRef,
        selectedBlueprintId,
        selectTimeline,
        selectBlueprintTab,
        clearSelectedProject,
        selectedProject,
        connectedBlueprints,
        steps,
        form,
    } = useTimelineSelection({
        initialProjectId,
        pendingIds,
        projects,
        blueprints,
        canWrite: hasWriteAccess,
        currentEmployeeId,
    });

    const [formSubmitDialogOpen, setFormSubmitDialogOpen] = useState(false);
    const [formSubmitInitialData, setFormSubmitInitialData] = useState<RowFormFieldInput[] | null>(null);

    const [formSubmitInitialFiles, setFormSubmitInitialFiles] = useState<StagedFormFiles>();
    const openFormSubmitDialog = () => {
        setFormSubmitInitialData(null);
        setFormSubmitInitialFiles(undefined);
        setFormSubmitDialogOpen(true);
    };
    const closeFormSubmitDialog = () => setFormSubmitDialogOpen(false);

    const [storedRowsByProject, setRowsByProject] = useState<BucketsByProject>({});
    const removedRows = useRemovedRows();
    const rowsByProject = useMemo(
        () => withoutRemovedRows(storedRowsByProject, removedRows),
        [storedRowsByProject, removedRows],
    );
    const [searchResults, setSearchResults] = useState<Record<string, RowsBucket> | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const searchQueryRef = useRef(searchQuery);
    useEffect(() => {
        searchQueryRef.current = searchQuery;
    }, [searchQuery]);
    const pendingRows = useIdSet();
    const markRowPending = pendingRows.add;
    const clearRowPending = pendingRows.remove;
    const pendingDoerChoices = useIdSet();
    const markDoerChoicePending = pendingDoerChoices.add;
    const clearDoerChoicePending = pendingDoerChoices.remove;
    const pendingResolvesRef = useRef<Map<string, { cancelled: boolean; settle: () => void }>>(new Map());
    const [mutationRevision, refreshAfterMutation] = useState(0);
    const mutationRevisions = useRef(new Map<string, number>());
    const fetchedProjectIdsRef = useRef<Set<string>>(new Set());
    const filtersRef = useRef(filters);
    useEffect(() => {
        filtersRef.current = filters;
    }, [filters]);

    const ownerIdRef = useRef(currentEmployeeId);
    useEffect(() => {
        ownerIdRef.current = currentEmployeeId;
    }, [currentEmployeeId]);
    const cachedRowsRef = useRef<CachedTimelineRow[]>([]);
    useEffect(() => {
        if (!currentEmployeeId) return;
        let cancelled = false;
        getCachedTimelineRows(currentEmployeeId).then((cached) => {
            if (!cancelled) cachedRowsRef.current = cached;
        });
        return () => {
            cancelled = true;
        };
    }, [currentEmployeeId]);

    useEffect(() => {
        setSearchResults(null);
        setSearchQuery('');
    }, [selectedProjectId]);

    const searchRequestRef = useRef<symbol | null>(null);
    const submitSearch = useCallback(
        (projectId: string, query: string, order: 'NEWEST' | 'OLDEST') => {
            const request = Symbol();
            searchRequestRef.current = request;
            void ChainlistTimelineService.searchRows(projectId, query, order)
                .then((blueprints) => {
                    if (searchRequestRef.current === request && selectedProjectIdRef.current === projectId) {
                        setSearchResults(toBucketMap(blueprints));
                    }
                })
                .catch((error) => {
                    if (searchRequestRef.current === request)
                        enqueue({ message: failureMessage(error, 'Search request failed') });
                });
        },
        [enqueue, selectedProjectIdRef],
    );

    const reconnectTick = useSocketReconnectTick();
    const handledReconnectTickRef = useRef(reconnectTick);
    useEffect(() => {
        if (handledReconnectTickRef.current === reconnectTick) return;
        handledReconnectTickRef.current = reconnectTick;
        fetchedProjectIdsRef.current.clear();
        const term = searchQueryRef.current;
        const projectId = selectedProjectIdRef.current;
        if (page === 'CHAINLISTS' && term && projectId) submitSearch(projectId, term, filtersRef.current.order);
    }, [page, reconnectTick, selectedProjectIdRef, submitSearch]);

    const handleListRowsFailure = (projectId: string, error: unknown) => {
        if (error instanceof TimelineUnavailableError) {
            if (selectedProjectIdRef.current === projectId) clearSelectedProject();
            onTimelineUnavailable(projectId);
        }
        enqueue({ message: failureMessage(error, 'Failed to load timeline') });
    };

    useEffect(() => {
        if (page !== 'CHAINLISTS' || !selectedProject || fetchedProjectIdsRef.current.has(selectedProject.id)) return;
        const projectId = selectedProject.id;
        fetchedProjectIdsRef.current.add(projectId);
        const revision = mutationRevisions.current.get(projectId);
        const cachedForProject = cachedRowsRef.current.filter((c) => c.project_id === projectId);
        if (cachedForProject.length > 0) {
            const cachedBuckets: Record<string, RowsBucket> = {};
            for (const c of cachedForProject) {
                const bucket = cachedBuckets[c.blueprint_id] ?? { rows: [], page: 1, hasNext: false };
                bucket.rows.push(c.row);
                cachedBuckets[c.blueprint_id] = bucket;
            }
            for (const bucket of Object.values(cachedBuckets)) {
                bucket.rows = sortTimelineRows(bucket.rows, filters.order);
            }
            startTransition(() =>
                setRowsByProject((prev) => (prev[projectId] ? prev : { ...prev, [projectId]: cachedBuckets })),
            );
        }
        ChainlistTimelineService.listRows(projectId, filters.order)
            .then((blueprints) => {
                if (filtersRef.current.order !== filters.order || mutationRevisions.current.get(projectId) !== revision)
                    return;
                startTransition(() => setRowsByProject((prev) => ({ ...prev, [projectId]: toBucketMap(blueprints) })));
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const b of blueprints) {
                        if (b.pagination.has_next) void cacheTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        else void reconcileCachedTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        primeFileCache(
                            b.rows.flatMap((row) => collectRowFileUrls(projectId, b.blueprint_id, row)),
                            ownerId,
                        );
                    }
                }
            })
            .catch((error: unknown) => {
                if (mutationRevisions.current.get(projectId) !== revision) return;
                fetchedProjectIdsRef.current.delete(projectId);
                handleListRowsFailure(projectId, error);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selectedProjectId, selectedProject, enqueue, reconnectTick, mutationRevision]);

    const appliedFiltersRef = useRef(filters.order);
    useEffect(() => {
        const applied = appliedFiltersRef.current;
        if (applied === filters.order) return;
        appliedFiltersRef.current = filters.order;
        if (page !== 'CHAINLISTS' || !selectedProjectId || !fetchedProjectIdsRef.current.has(selectedProjectId)) return;
        const projectId = selectedProjectId;
        const revision = mutationRevisions.current.get(projectId);
        if (searchQuery) submitSearch(projectId, searchQuery, filters.order);
        ChainlistTimelineService.listRows(projectId, filters.order)
            .then((blueprints) => {
                if (filtersRef.current.order !== filters.order || mutationRevisions.current.get(projectId) !== revision)
                    return;
                startTransition(() => setRowsByProject((prev) => ({ ...prev, [projectId]: toBucketMap(blueprints) })));
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const b of blueprints) {
                        if (b.pagination.has_next) void cacheTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        else void reconcileCachedTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        primeFileCache(
                            b.rows.flatMap((row) => collectRowFileUrls(projectId, b.blueprint_id, row)),
                            ownerId,
                        );
                    }
                }
            })
            .catch((error: unknown) => {
                if (mutationRevisions.current.get(projectId) === revision) handleListRowsFailure(projectId, error);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order]);

    const searchRows = (q: string, order: 'NEWEST' | 'OLDEST') => {
        if (!selectedProjectId) return;
        const trimmed = q.trim();
        searchRequestRef.current = null;
        searchQueryRef.current = trimmed;
        setSearchResults(null);
        setSearchQuery(trimmed);
        if (trimmed) submitSearch(selectedProjectId, trimmed, order);
    };

    const loadingMoreRef = useRef(new Set<string>());
    const loadMoreForBlueprint = async (projectId: string, blueprintId: string) => {
        const bucket = searchQuery ? searchResults?.[blueprintId] : rowsByProject[projectId]?.[blueprintId];
        const requestKey = JSON.stringify([projectId, blueprintId, searchQuery, filters.order]);
        if (!bucket?.hasNext || loadingMoreRef.current.has(requestKey)) return;
        loadingMoreRef.current.add(requestKey);
        const activeSearch = searchRequestRef.current;
        const ownerId = ownerIdRef.current;
        const revision = mutationRevisions.current.get(projectId);
        try {
            const result = searchQuery
                ? await ChainlistTimelineService.searchMoreRows(
                      projectId,
                      blueprintId,
                      searchQuery,
                      bucket.page + 1,
                      filters.order,
                  )
                : await ChainlistTimelineService.listMoreRows(projectId, blueprintId, bucket.page + 1, filters.order);
            const merged: RowsBucket = {
                rows: mergeById(bucket.rows, result.rows),
                page: result.pagination.current_page,
                hasNext: result.pagination.has_next,
            };
            if (
                ownerIdRef.current !== ownerId ||
                mutationRevisions.current.get(projectId) !== revision ||
                selectedProjectIdRef.current !== projectId ||
                searchQueryRef.current !== searchQuery ||
                (searchQuery && activeSearch !== searchRequestRef.current) ||
                filtersRef.current.order !== filters.order
            )
                return;
            if (!searchQuery && ownerId) void cacheTimelineRows(ownerId, projectId, blueprintId, result.rows);
            if (searchQuery) setSearchResults((prev) => (prev ? { ...prev, [blueprintId]: merged } : prev));
            else {
                setRowsByProject((prev) => ({ ...prev, [projectId]: { ...prev[projectId], [blueprintId]: merged } }));
                if (ownerId)
                    primeFileCache(
                        result.rows.flatMap((row) => collectRowFileUrls(projectId, blueprintId, row)),
                        ownerId,
                    );
            }
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to load more rows') });
        } finally {
            loadingMoreRef.current.delete(requestKey);
        }
    };

    const loadMoreRows = async () => {
        if (!selectedProjectId || !selectedBlueprintId) return;
        const projectId = selectedProjectId;
        await Promise.all(connectedBlueprints.map((b) => loadMoreForBlueprint(projectId, b.id)));
    };

    useSocketEvents(
        {
            'chainlists:reconcile': ({ endpoint, params, status }) => {
                const { rowId } = params ?? {};
                const pipelineChange = endpoint.startsWith('pipeline.');
                const projectId = pipelineChange
                    ? (params?.projectId ?? selectedProjectIdRef.current)
                    : params?.projectId;
                if (pipelineChange && !params?.projectId) fetchedProjectIdsRef.current.clear();
                if (!projectId) return;
                mutationRevisions.current.set(projectId, (mutationRevisions.current.get(projectId) ?? 0) + 1);
                if (rowId && endpoint === ApiEndpoint.chainlist.timelineRowRemove && status === 204) {
                    if (ownerIdRef.current) void removeCachedTimelineRow(ownerIdRef.current, rowId);
                    setRowsByProject((previous) => {
                        const buckets = previous[projectId];
                        if (!buckets) return previous;
                        return {
                            ...previous,
                            [projectId]: Object.fromEntries(
                                Object.entries(buckets).map(([id, bucket]) => [
                                    id,
                                    { ...bucket, rows: bucket.rows.filter(({ id }) => id !== rowId) },
                                ]),
                            ),
                        };
                    });
                }
                fetchedProjectIdsRef.current.delete(projectId);
                if (selectedProjectIdRef.current === projectId) {
                    const query = searchQueryRef.current;
                    if (query) submitSearch(projectId, query, filtersRef.current.order);
                    refreshAfterMutation((revision) => revision + 1);
                }
            },
            'chainlists:timeline:row:create': ({ project_id, blueprint_id, row }) => {
                if (!fetchedProjectIdsRef.current.has(project_id)) return;
                setRowsByProject((prev) =>
                    applyRowUpsert(prev, { project_id, blueprint_id, row }, filtersRef.current.order),
                );
                if (project_id === selectedProjectIdRef.current) {
                    setSearchResults((prev) =>
                        prev
                            ? applySearchRowUpsert(
                                  prev,
                                  blueprint_id,
                                  row,
                                  searchQuery,
                                  filtersRef.current.order,
                                  searchContextFields(row, blueprint_id, project_id),
                              )
                            : prev,
                    );
                }
                if (ownerIdRef.current) {
                    void cacheTimelineRow(ownerIdRef.current, project_id, blueprint_id, row);
                    primeFileCache(collectRowFileUrls(project_id, blueprint_id, row), ownerIdRef.current);
                }
            },

            'chainlists:timeline:task:resolve': ({ project_id, tasks, optimistic }) => {
                if (!optimistic && project_id === selectedProjectIdRef.current && searchQueryRef.current) {
                    submitSearch(project_id, searchQueryRef.current, filtersRef.current.order);
                }
                for (const t of tasks) {
                    const pending = pendingResolvesRef.current.get(t.id);
                    if (!pending) continue;
                    pending.cancelled = true;
                    pending.settle();
                    pendingResolvesRef.current.delete(t.id);
                }
                const touched: { blueprintId: string; previous: TaskRow; row: TaskRow }[] = [];
                const taskById = new Map(tasks.map((t) => [t.id, t]));
                const patchBuckets = (buckets: Record<string, RowsBucket>) =>
                    Object.fromEntries(
                        Object.entries(buckets).map(([blueprintId, bucket]) => [
                            blueprintId,
                            {
                                ...bucket,
                                rows: bucket.rows.map((row) => {
                                    if (!row.points.some((point) => taskById.has(point.id))) return row;
                                    const updated = {
                                        ...row,
                                        points: row.points.map((point) => taskById.get(point.id) ?? point),
                                    };
                                    touched.push({ blueprintId, previous: row, row: updated });
                                    return updated;
                                }),
                            },
                        ]),
                    );
                if (fetchedProjectIdsRef.current.has(project_id)) {
                    setRowsByProject((prev) => {
                        const buckets = prev[project_id];
                        if (!buckets) return prev;
                        return { ...prev, [project_id]: patchBuckets(buckets) };
                    });
                }
                if (project_id === selectedProjectIdRef.current) {
                    setSearchResults((prev) => (prev ? patchBuckets(prev) : prev));
                }
                if (!optimistic && ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const { blueprintId, previous, row } of touched) {
                        void cacheTimelineRow(ownerId, project_id, blueprintId, row);
                        syncFileCache(
                            collectRowFileUrls(project_id, blueprintId, previous),
                            collectRowFileUrls(project_id, blueprintId, row),
                            ownerId,
                        );
                    }
                }
            },

            'pipelines:step:create': ({ blueprint_id, tasks }) => {
                if (tasks.length === 0) return;
                const touched: { projectId: string; row: TaskRow }[] = [];
                setRowsByProject((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const task of tasks) {
                        const buckets = next[task.project_id];
                        const bucket = buckets?.[blueprint_id];
                        if (!bucket) continue;
                        const rowIndex = bucket.rows.findIndex((r) => r.id === task.row_id);
                        if (rowIndex === -1) continue;
                        const row = bucket.rows[rowIndex];
                        if (row.points.some((p) => p.id === task.id)) continue;
                        const updatedRows = [...bucket.rows];
                        updatedRows[rowIndex] = { ...row, points: [...row.points, task] };
                        next[task.project_id] = { ...buckets, [blueprint_id]: { ...bucket, rows: updatedRows } };
                        touched.push({ projectId: task.project_id, row: updatedRows[rowIndex] });
                        changed = true;
                    }
                    return changed ? next : prev;
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const bucket = prev[blueprint_id];
                    if (!bucket) return prev;
                    let changed = false;
                    const updatedRows = bucket.rows.map((row) => {
                        const task = tasks.find(
                            (t) => t.row_id === row.id && t.project_id === selectedProjectIdRef.current,
                        );
                        if (!task || row.points.some((p) => p.id === task.id)) return row;
                        changed = true;
                        return { ...row, points: [...row.points, task] };
                    });
                    return changed ? { ...prev, [blueprint_id]: { ...bucket, rows: updatedRows } } : prev;
                });
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const { projectId, row } of touched)
                        void cacheTimelineRow(ownerId, projectId, blueprint_id, row);
                }
            },

            'pipelines:step:remove': ({ blueprint_id, id }) => {
                const touched: { projectId: string; row: TaskRow }[] = [];
                setRowsByProject((prev) => {
                    let changed = false;
                    const next = { ...prev };
                    for (const [projectId, buckets] of Object.entries(next)) {
                        const bucket = buckets[blueprint_id];
                        if (!bucket || !bucket.rows.some((row) => row.points.some((p) => p.step_id === id))) continue;
                        const updatedRows = bucket.rows.map((row) => {
                            if (!row.points.some((p) => p.step_id === id)) return row;
                            const updated = { ...row, points: row.points.filter((p) => p.step_id !== id) };
                            touched.push({ projectId, row: updated });
                            return updated;
                        });
                        next[projectId] = { ...buckets, [blueprint_id]: { ...bucket, rows: updatedRows } };
                        changed = true;
                    }
                    return changed ? next : prev;
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const bucket = prev[blueprint_id];
                    if (!bucket || !bucket.rows.some((row) => row.points.some((p) => p.step_id === id))) return prev;
                    return {
                        ...prev,
                        [blueprint_id]: {
                            ...bucket,
                            rows: bucket.rows.map((row) => ({
                                ...row,
                                points: row.points.filter((p) => p.step_id !== id),
                            })),
                        },
                    };
                });
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const { projectId, row } of touched)
                        void cacheTimelineRow(ownerId, projectId, blueprint_id, row);
                }
            },

            'chainlists:timeline:row:modify': ({ project_id, blueprint_id, row }) => {
                if (!fetchedProjectIdsRef.current.has(project_id)) return;
                let previousRow: TaskRow | undefined;
                setRowsByProject((prev) => {
                    previousRow = prev[project_id]?.[blueprint_id]?.rows.find((r) => r.id === row.id);
                    return applyRowUpsert(prev, { project_id, blueprint_id, row }, filtersRef.current.order);
                });
                if (project_id === selectedProjectIdRef.current) {
                    setSearchResults((prev) =>
                        prev
                            ? applySearchRowUpsert(
                                  prev,
                                  blueprint_id,
                                  row,
                                  searchQuery,
                                  filtersRef.current.order,
                                  searchContextFields(row, blueprint_id, project_id),
                              )
                            : prev,
                    );
                }
                if (ownerIdRef.current) {
                    void cacheTimelineRow(ownerIdRef.current, project_id, blueprint_id, row);
                    syncFileCache(
                        previousRow && collectRowFileUrls(project_id, blueprint_id, previousRow),
                        collectRowFileUrls(project_id, blueprint_id, row),
                        ownerIdRef.current,
                    );
                }
            },

            'chainlists:timeline:row:remove': ({ project_id, blueprint_id, id }) => {
                if (!fetchedProjectIdsRef.current.has(project_id)) return;
                let removedRow: TaskRow | undefined;
                setRowsByProject((prev) => {
                    const buckets = prev[project_id];
                    const bucket = buckets?.[blueprint_id];
                    if (!bucket) return prev;
                    removedRow = bucket.rows.find((r) => r.id === id);
                    return {
                        ...prev,
                        [project_id]: {
                            ...buckets,
                            [blueprint_id]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== id) },
                        },
                    };
                });
                if (project_id === selectedProjectIdRef.current) {
                    setSearchResults((prev) => {
                        if (!prev) return prev;
                        const bucket = prev[blueprint_id];
                        if (!bucket) return prev;
                        return { ...prev, [blueprint_id]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== id) } };
                    });
                }
                if (ownerIdRef.current) {
                    void removeCachedTimelineRow(ownerIdRef.current, id);
                    if (removedRow)
                        syncFileCache(collectRowFileUrls(project_id, blueprint_id, removedRow), [], ownerIdRef.current);
                }
            },
        },
        [searchQuery, searchContextFields],
    );

    const activeBucket = selectedBlueprintId
        ? searchQuery
            ? searchResults?.[selectedBlueprintId]
            : selectedProjectId
              ? rowsByProject[selectedProjectId]?.[selectedBlueprintId]
              : undefined
        : undefined;
    const repeatPreviews = usePipelineRepeatPreviews(currentEmployeeId);
    const formPreviews = useFormSubmissionPreviews(currentEmployeeId);
    const selectedBlueprint = connectedBlueprints.find(({ id }) => id === selectedBlueprintId);
    const rows = useMemo(() => {
        const listed = activeBucket?.rows ?? EMPTY_ROWS;
        const shown = listed.filter((row) => !removedRows.has(row.id));
        if (selectedProject && selectedBlueprint) {
            const confirmed = rowsByProject[selectedProject.id]?.[selectedBlueprint.id]?.rows ?? EMPTY_ROWS;
            let serial = nextPreviewSerial(selectedProject, confirmed, selectedBlueprint.id);
            const repeats =
                selectedBlueprint.id === selectedProject.blueprint.id
                    ? repeatPreviews.flatMap((repeat) =>
                          repeat.project.id === selectedProject.id
                              ? [previewRepeatingRow(repeat, selectedBlueprint, serial++)]
                              : [],
                      )
                    : [];
            const submissions = formPreviews.flatMap((preview) => {
                if (preview.projectId !== selectedProject.id || preview.blueprintId !== selectedBlueprint.id) return [];
                return [
                    previewFormRow(
                        preview.id,
                        preview.createdAt,
                        preview.items,
                        preview.form,
                        selectedBlueprint,
                        serial++,
                    ),
                ];
            });
            for (const row of [...repeats, ...submissions]) {
                if (!searchQuery) shown.push(row);
                else {
                    const scope = { [selectedBlueprint.id]: { rows: [], page: 1, hasNext: false } };
                    const matched = applySearchRowUpsert(
                        scope,
                        selectedBlueprint.id,
                        row,
                        searchQuery,
                        filters.order,
                        searchContextFields(row, selectedBlueprint.id, selectedProject.id),
                    );
                    shown.push(...matched[selectedBlueprint.id].rows);
                }
            }
        }
        return withoutRemovedRowFiles(
            sortTimelineRows(shown, filters.order),
            removedFiles,
            selectedProject?.id ?? '',
            selectedBlueprintId ?? '',
        );
    }, [
        activeBucket,
        filters.order,
        removedRows,
        removedFiles,
        repeatPreviews,
        formPreviews,
        selectedProject,
        selectedBlueprint,
        selectedBlueprintId,
        rowsByProject,
        searchQuery,
        searchContextFields,
    ]);
    const rowsLoaded = activeBucket !== undefined;
    const rowsHasNextPage = activeBucket?.hasNext ?? false;

    const prepareRowPreview = useCallback(
        (formData: RowFormFieldInput[]) => {
            if (!selectedProjectId || !selectedBlueprintId || steps.length === 0) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;

            const removeOptimisticRow = (tempId: string) => {
                socket.emitLocal('chainlists:timeline:row:remove', {
                    id: tempId,
                    project_id: projectId,
                    blueprint_id: blueprintId,
                });
                setRowsByProject((prev) => {
                    const buckets = prev[projectId];
                    const bucket = buckets?.[blueprintId];
                    if (!bucket) return prev;
                    return {
                        ...prev,
                        [projectId]: {
                            ...buckets,
                            [blueprintId]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== tempId) },
                        },
                    };
                });
                clearRowPending(tempId);
                if (ownerIdRef.current) void removeCachedTimelineRow(ownerIdRef.current, tempId);
            };

            const tempId = `temp_row_${Date.now()}`;
            const existingRows = rowsByProject[projectId]?.[blueprintId]?.rows ?? [];
            const optimisticRow = previewFormRow(
                tempId,
                new Date().toISOString(),
                formData,
                form,
                { id: blueprintId, steps },
                existingRows.reduce((max, row) => Math.max(max, row.serial_number), 0) + 1,
            );
            const nextSerial = optimisticRow.serial_number;

            setRowsByProject((prev) =>
                applyRowUpsert(
                    prev,
                    { project_id: projectId, blueprint_id: blueprintId, row: optimisticRow },
                    filtersRef.current.order,
                ),
            );
            markRowPending(tempId);
            if (ownerIdRef.current) void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, optimisticRow);
            socket.emitLocal('chainlists:timeline:row:create', {
                project_id: projectId,
                blueprint_id: blueprintId,
                row: optimisticRow as unknown as SocketChainlistTimelineRow,
            });
            const firstStep = steps[0]!;
            if (firstStep.type === 'STEP' && !firstStep.setting_utility_mode && !firstStep.setting_choose_doer) {
                const duration = effectiveStepDuration(firstStep, optimisticRow.form_data);
                socket.emitLocal('chainlists:workspace:task:create', {
                    task: {
                        id: optimisticRow.points[0]!.id,
                        step_id: firstStep.id,
                        step_name: firstStep.name,
                        planned_at: new Date(Date.now() + duration * 60000).toISOString(),
                        duration,
                        setting_file_upload: firstStep.setting_file_upload,
                        setting_remarks: firstStep.setting_remarks,
                        setting_record_location: firstStep.setting_record_location,
                        attachments: [],
                        remarks: null,
                        location: null,
                        row_id: tempId,
                        serial_number: nextSerial,
                        form_data: optimisticRow.form_data as SocketWorkspaceTask['form_data'],
                        row_created_at: optimisticRow.created_at,
                        project_id: projectId,
                        project_name: selectedProject?.name ?? '',
                        blueprint_id: blueprintId,
                        blueprint_name: blueprints.find((b) => b.id === blueprintId)?.name ?? '',
                        chosen_doer_id: null,
                    },
                });
            }

            return {
                confirm: (row: TaskRow) => {
                    clearRowPending(tempId);
                    rekeyPreview(rowFilesPreviewKey(tempId), rowFilesPreviewKey(row.id));
                    setRowsByProject((prev) =>
                        replaceTempRow(
                            prev,
                            { project_id: projectId, blueprint_id: blueprintId, row },
                            tempId,
                            filtersRef.current.order,
                        ),
                    );
                    if (selectedProjectIdRef.current === projectId) {
                        setSearchResults((prev) =>
                            prev
                                ? applySearchRowUpsert(
                                      prev,
                                      blueprintId,
                                      row,
                                      searchQueryRef.current,
                                      filtersRef.current.order,
                                      searchContextFields(row, blueprintId, projectId),
                                  )
                                : prev,
                        );
                    }
                    if (ownerIdRef.current) void removeCachedTimelineRow(ownerIdRef.current, tempId);
                    socket.emitLocal('chainlists:timeline:row:remove', {
                        id: tempId,
                        project_id: projectId,
                        blueprint_id: blueprintId,
                    });
                },
                remove: () => removeOptimisticRow(tempId),
            };
        },
        [
            selectedProjectId,
            selectedBlueprintId,
            steps,
            form,
            rowsByProject,
            blueprints,
            searchContextFields,
            selectedProject?.name,
            markRowPending,
            clearRowPending,
            selectedProjectIdRef,
            rekeyPreview,
        ],
    );

    const [formSubmitRevision, setFormSubmitRevision] = useState(0);
    const restoreFormSubmit = (
        projectId: string,
        blueprintId: string,
        data: RowFormFieldInput[],
        files: StagedFormFiles,
    ) => {
        if (!mountedRef.current) {
            openFormSubmit({ projectId, blueprintId, initialData: data, initialFiles: files });
            return;
        }
        selectTimeline(projectId);
        selectBlueprintTab(blueprintId);
        setFormSubmitInitialData(data);
        setFormSubmitInitialFiles(files);
        setFormSubmitRevision((revision) => revision + 1);
        setFormSubmitDialogOpen(true);
    };

    const patchStepEdit = useCallback(
        (
            projectId: string,
            blueprintId: string,
            taskId: string,
            changes: Partial<TaskPoint>,
            persist = true,
            expectedRemarks?: string | null,
        ) => {
            const apply = (bucket: RowsBucket) => ({
                ...bucket,
                rows: bucket.rows.map((row) =>
                    row.points.some((point) => point.id === taskId)
                        ? {
                              ...row,
                              points: row.points.map((point) =>
                                  point.id === taskId &&
                                  (expectedRemarks === undefined || point.remarks === expectedRemarks)
                                      ? { ...point, ...changes }
                                      : point,
                              ),
                          }
                        : row,
                ),
            });
            setRowsByProject((previous) => {
                const bucket = previous[projectId]?.[blueprintId];
                if (!bucket) return previous;
                return { ...previous, [projectId]: { ...previous[projectId], [blueprintId]: apply(bucket) } };
            });
            if (selectedProjectIdRef.current === projectId) {
                setSearchResults((previous) =>
                    previous?.[blueprintId] ? { ...previous, [blueprintId]: apply(previous[blueprintId]) } : previous,
                );
            }
            if (persist && ownerIdRef.current) {
                void patchCachedTimelinePoint(ownerIdRef.current, projectId, blueprintId, taskId, changes);
            }
        },
        [selectedProjectIdRef],
    );

    const uploadTaskFiles = useCallback(
        async (taskId: string, files: File[]) => {
            if (!selectedProjectId || !selectedBlueprintId || files.length === 0) return;
            const row = rows.find((candidate) => candidate.points.some((point) => point.id === taskId));
            const point = row?.points.find((candidate) => candidate.id === taskId);
            if (!row || !point) return;
            const ownerId = ownerIdRef.current;
            await enqueueStepEdit(
                enqueue,
                ownerId,
                taskId,
                'Files will be uploaded',
                async () => {
                    const task = await ChainlistService.uploadTaskFilesGrouped(
                        {
                            projectId: selectedProjectId,
                            blueprintId: point.blueprint_id,
                            rowId: row.id,
                            stepId: point.step_id,
                            taskId,
                        },
                        files,
                        ownerId,
                    );
                    if (task)
                        patchStepEdit(selectedProjectId, selectedBlueprintId, taskId, {
                            attachments: task.attachments,
                        });
                },
                'Failed to upload files',
            );
        },
        [selectedProjectId, selectedBlueprintId, rows, enqueue, patchStepEdit],
    );

    const saveRemarks = useCallback(
        (taskId: string, remarks: string, expectedRemarks: string) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const existing = activeBucket?.rows.flatMap((row) => row.points).find((point) => point.id === taskId);
            const next = remarks.trim() || null;
            if (!existing || next === existing.remarks) return;
            void enqueueStepEdit(
                enqueue,
                ownerIdRef.current,
                taskId,
                'Remarks will be updated',
                async () => {
                    const task = await ChainlistService.updateTaskRemarks(
                        selectedProjectId,
                        taskId,
                        remarks,
                        expectedRemarks.trim() || null,
                    );
                    if (task) patchStepEdit(selectedProjectId, selectedBlueprintId, taskId, { remarks: task.remarks });
                },
                'Failed to save remarks',
                () =>
                    patchStepEdit(
                        selectedProjectId,
                        selectedBlueprintId,
                        taskId,
                        { remarks: existing.remarks },
                        false,
                        next,
                    ),
                () => patchStepEdit(selectedProjectId, selectedBlueprintId, taskId, { remarks: next }, false),
            );
        },
        [selectedProjectId, selectedBlueprintId, activeBucket, enqueue, patchStepEdit],
    );

    const removeRow = useCallback(
        (rowId: string) => {
            if (!selectedProjectId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const row = rows.find((r) => r.id === rowId);
            if (!row || !blueprintId) return;
            queueRowRemoval({
                rowId,
                row: { blueprintId, serialNumber: row.serial_number, formData: row.form_data },
                remove: () => ChainlistTimelineService.removeRow(projectId, rowId),
                enqueue,
            });
        },
        [selectedProjectId, selectedBlueprintId, rows, enqueue],
    );

    const resolvePoint = useCallback(
        async (rowId: string, pointIndex: number, resolution: PointResolution) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const task = rowsByProject[projectId]?.[blueprintId]?.rows.find((r) => r.id === rowId)?.points[pointIndex];
            if (!task) return;

            let place: Place | undefined;
            const step = steps.find((s) => s.id === task.step_id);
            if (step?.setting_record_location) {
                try {
                    place = await getCurrentPlace();
                } catch (error) {
                    enqueue({ message: failureMessage(error, 'Failed to get your location') });
                    return;
                }
            }

            const release = beginChainlistAction(ownerIdRef.current, task.id);
            if (!release) return;
            const previousTask = task;
            const applyResolution = (nextResolution: PointResolution | null) =>
                setRowsByProject((prev) => {
                    const buckets = prev[projectId];
                    const bucket = buckets?.[blueprintId];
                    if (!bucket) return prev;
                    return {
                        ...prev,
                        [projectId]: {
                            ...buckets,
                            [blueprintId]: {
                                ...bucket,
                                rows: bucket.rows.map((row) =>
                                    row.id !== rowId
                                        ? row
                                        : {
                                              ...row,
                                              points: row.points.map((point, i) =>
                                                  i === pointIndex ? { ...point, resolution: nextResolution } : point,
                                              ),
                                          },
                                ),
                            },
                        },
                    };
                });
            const broadcastResolution = (nextTask: typeof task) =>
                socket.emitLocal('chainlists:timeline:task:resolve', {
                    project_id: projectId,
                    tasks: [nextTask as unknown as SocketChainlistTask],
                    optimistic: true,
                });

            applyResolution(resolution);
            broadcastResolution({ ...task, resolution, resolved_at: new Date().toISOString() });

            const pendingResolve = { cancelled: false, settle: () => {} };
            pendingResolvesRef.current.set(task.id, pendingResolve);

            const dismiss = enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () => {
                    if (pendingResolve.cancelled) {
                        release();
                        return;
                    }
                    return ChainlistService.resolveTask(projectId, task.id, resolution, place)
                        .then(
                            (result) => {
                                pendingResolvesRef.current.delete(task.id);
                                if (!result) return;
                                const { tasks, newRows, modifiedRow } = result;
                                let updatedRow: TaskRow | undefined;
                                setRowsByProject((prev) => {
                                    const buckets = prev[projectId];
                                    const bucket = buckets?.[blueprintId];
                                    let next = prev;
                                    if (bucket) {
                                        const updatedRows = bucket.rows.map((row) => {
                                            if (row.id !== rowId) return row;
                                            updatedRow = {
                                                ...row,
                                                points: row.points.map(
                                                    (point) => tasks.find((t) => t.id === point.id) ?? point,
                                                ),
                                            };
                                            return updatedRow;
                                        });
                                        next = {
                                            ...prev,
                                            [projectId]: {
                                                ...buckets,
                                                [blueprintId]: { ...bucket, rows: updatedRows },
                                            },
                                        };
                                    }
                                    for (const newRow of newRows)
                                        next = applyRowUpsert(next, newRow, filtersRef.current.order);
                                    if (modifiedRow) next = applyRowUpsert(next, modifiedRow, filtersRef.current.order);
                                    return next;
                                });
                                if (ownerIdRef.current) {
                                    const ownerId = ownerIdRef.current;
                                    if (updatedRow) void cacheTimelineRow(ownerId, projectId, blueprintId, updatedRow);
                                    for (const newRow of newRows) {
                                        void cacheTimelineRow(
                                            ownerId,
                                            newRow.project_id,
                                            newRow.blueprint_id,
                                            newRow.row,
                                        );
                                    }
                                    if (modifiedRow) {
                                        void cacheTimelineRow(
                                            ownerId,
                                            modifiedRow.project_id,
                                            modifiedRow.blueprint_id,
                                            modifiedRow.row,
                                        );
                                    }
                                }
                            },
                            (error: unknown) => {
                                pendingResolvesRef.current.delete(task.id);
                                applyResolution(previousTask.resolution);
                                broadcastResolution(previousTask);
                                enqueue({
                                    message: failureMessage(error, 'Failed to resolve step'),
                                    immediate: true,
                                });
                            },
                        )
                        .finally(release);
                },
                onUndo: () => {
                    release();
                    pendingResolvesRef.current.delete(task.id);
                    applyResolution(previousTask.resolution);
                    broadcastResolution(previousTask);
                },
            });
            pendingResolve.settle = dismiss;
        },
        [selectedProjectId, selectedBlueprintId, rowsByProject, steps, enqueue],
    );

    const chooseDoer = useCallback(
        (rowId: string, pointIndex: number, doerChoice: DoerChoice) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const row =
                searchResults?.[blueprintId]?.rows.find((r) => r.id === rowId) ??
                rowsByProject[projectId]?.[blueprintId]?.rows.find((r) => r.id === rowId);
            const task = row?.points[pointIndex];
            if (!row || !task) return;

            const release = beginChainlistAction(ownerIdRef.current, task.id);
            if (!release) return;
            const previousChosenDoerId = task.chosen_doer_id;
            const previousPlannedAt = task.planned_at;
            const previousResolution = task.resolution;
            const step = steps.find((s) => s.id === task.step_id);
            const isSkip = doerChoice.choice === 'SKIP';
            const nextPlannedAt = isSkip
                ? null
                : (previousPlannedAt ??
                  (step
                      ? estimateChosenDoerPlannedAt({
                            step,
                            steps,
                            points: row.points,
                            formData: row.form_data,
                            calendar: officeCalendar,
                            getStartTime: (id) => getEmployeeById(id)?.start_time,
                        })
                      : new Date().toISOString()));
            const patchRowPoints = (patch: (point: TaskPoint) => TaskPoint) => {
                const patchBucket = (bucket: RowsBucket) => ({
                    ...bucket,
                    rows: bucket.rows.map((item) =>
                        item.id === rowId ? { ...item, points: item.points.map(patch) } : item,
                    ),
                });
                const patchBuckets = (buckets: Record<string, RowsBucket>) => {
                    const bucket = buckets[blueprintId];
                    return bucket ? { ...buckets, [blueprintId]: patchBucket(bucket) } : buckets;
                };
                setRowsByProject((prev) =>
                    prev[projectId] ? { ...prev, [projectId]: patchBuckets(prev[projectId]!) } : prev,
                );
                if (selectedProjectIdRef.current === projectId)
                    setSearchResults((prev) => (prev ? patchBuckets(prev) : prev));
            };
            const nextDoerId = doerChoice.choice === 'DOER' ? doerChoice.employee_id : null;
            const nextResolution = isSkip ? 'CANCELLED' : null;
            const restoreChoice = () =>
                patchRowPoints((point) =>
                    point.id === task.id &&
                    point.chosen_doer_id === nextDoerId &&
                    point.planned_at === nextPlannedAt &&
                    point.resolution === nextResolution &&
                    point.resolved_at === task.resolved_at
                        ? {
                              ...point,
                              chosen_doer_id: previousChosenDoerId,
                              planned_at: previousPlannedAt,
                              resolution: previousResolution,
                          }
                        : point,
                );

            patchRowPoints((point) =>
                point.id === task.id
                    ? { ...point, chosen_doer_id: nextDoerId, planned_at: nextPlannedAt, resolution: nextResolution }
                    : point,
            );
            markDoerChoicePending(task.id);

            enqueue({
                message:
                    doerChoice.choice === 'DOER'
                        ? 'Doer will be assigned'
                        : doerChoice.choice === 'EVERYONE'
                          ? 'Doers will be assigned'
                          : 'Step will be skipped',
                undo: true,
                onCommit: () =>
                    ChainlistService.chooseTaskDoer(projectId, task.id, doerChoice)
                        .then(
                            (result) => {
                                clearDoerChoicePending(task.id);
                                if (!result) return;
                                const { tasks, newRows, modifiedRow } = result;
                                const updatedTasks = new Map(tasks.map((item) => [item.id, item]));
                                const patch = (point: TaskPoint) => updatedTasks.get(point.id) ?? point;
                                patchRowPoints(patch);
                                setRowsByProject((prev) => {
                                    let next = prev;
                                    for (const newRow of newRows)
                                        next = applyRowUpsert(next, newRow, filtersRef.current.order);
                                    if (modifiedRow) next = applyRowUpsert(next, modifiedRow, filtersRef.current.order);
                                    return next;
                                });
                                if (ownerIdRef.current) {
                                    const ownerId = ownerIdRef.current;
                                    if (tasks.length && modifiedRow?.row.id !== rowId)
                                        void cacheTimelineRow(ownerId, projectId, blueprintId, {
                                            ...row,
                                            points: row.points.map(patch),
                                        });
                                    for (const newRow of newRows) {
                                        void cacheTimelineRow(
                                            ownerId,
                                            newRow.project_id,
                                            newRow.blueprint_id,
                                            newRow.row,
                                        );
                                    }
                                    if (modifiedRow) {
                                        void cacheTimelineRow(
                                            ownerId,
                                            modifiedRow.project_id,
                                            modifiedRow.blueprint_id,
                                            modifiedRow.row,
                                        );
                                    }
                                }
                            },
                            (error: unknown) => {
                                clearDoerChoicePending(task.id);
                                restoreChoice();
                                enqueue({
                                    message: failureMessage(error, 'Failed to assign doer'),
                                    immediate: true,
                                });
                            },
                        )
                        .finally(release),
                onUndo: () => {
                    release();
                    clearDoerChoicePending(task.id);
                    restoreChoice();
                },
            });
        },
        [
            selectedProjectId,
            selectedProjectIdRef,
            selectedBlueprintId,
            rowsByProject,
            searchResults,
            steps,
            officeCalendar,
            getEmployeeById,
            markDoerChoicePending,
            clearDoerChoicePending,
            enqueue,
        ],
    );

    const deleteTaskAttachment = useCallback(
        (taskId: string, file: ChainlistFile) => {
            if (!selectedProjectId) return;
            const projectId = selectedProjectId;
            const point = rows.flatMap((row) => row.points).find((p) => p.id === taskId);
            if (!point || !point.attachments.some((a) => isSameChainlistFile(a, file))) return;
            queueFileRemoval({
                ownerId: ownerIdRef.current,
                targetId: taskId,
                url: stepFileUrl(projectId, point.blueprint_id, point.step_id, file),
                type: file.type,
                remove: () => ChainlistService.removeTaskAttachment(projectId, point, file, ownerIdRef.current),
                enqueue,
            });
        },
        [selectedProjectId, rows, enqueue],
    );

    const deleteFormPhoto = useCallback(
        (rowId: string, file: ChainlistFile) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const row = rows.find((r) => r.id === rowId);
            if (!row || !formDataHasFile(row.form_data, file)) return;
            queueFileRemoval({
                ownerId: ownerIdRef.current,
                targetId: rowId,
                url: blueprintFileUrl(projectId, blueprintId, file),
                type: file.type,
                remove: () => ChainlistService.removeFormAttachment(projectId, blueprintId, file, ownerIdRef.current),
                enqueue,
            });
        },
        [selectedProjectId, selectedBlueprintId, rows, enqueue],
    );

    const getLinkProgress = useCallback(
        (targetBlueprintId: string, linkedRowId: string | null): { done: number; total: number } => {
            const row =
                linkedRowId && selectedProjectId
                    ? rowsByProject[selectedProjectId]?.[targetBlueprintId]?.rows.find((r) => r.id === linkedRowId)
                    : undefined;
            const targetSteps = blueprints.find((b) => b.id === targetBlueprintId)?.steps ?? [];
            return getLinkedRowProgress(targetSteps, row);
        },
        [selectedProjectId, rowsByProject, blueprints],
    );

    const getLinkNodeCount = useCallback(
        (targetBlueprintId: string, serialNumber: number): number => {
            const rows = selectedProjectId ? (rowsByProject[selectedProjectId]?.[targetBlueprintId]?.rows ?? []) : [];
            return rows.filter((r) => r.serial_number === serialNumber).length;
        },
        [selectedProjectId, rowsByProject],
    );

    const getLinkFormData = useCallback(
        (targetBlueprintId: string, serialNumber: number, confirmed: RowFormField[]): RowFormField[] => {
            const rows = selectedProjectId ? (rowsByProject[selectedProjectId]?.[targetBlueprintId]?.rows ?? []) : [];
            const pendingAdds = rows.filter((r) => r.serial_number === serialNumber && pendingRows.ids.has(r.id));
            const pendingRemoves = [...removedRows.values()].filter(
                (removed) =>
                    !removed.settled &&
                    removed.blueprintId === targetBlueprintId &&
                    removed.serialNumber === serialNumber,
            );
            const withAdds = pendingAdds.reduce((acc, r) => mergeLinkFormData(acc, r.form_data), confirmed);
            return pendingRemoves.reduce((acc, r) => mergeLinkFormData(acc, negateFormFields(r.formData)), withAdds);
        },
        [selectedProjectId, rowsByProject, pendingRows.ids, removedRows],
    );

    return {
        hasWriteAccess,
        formSubmitDialogOpen,
        formSubmitInitialData,
        formSubmitInitialFiles,
        openFormSubmitDialog,
        closeFormSubmitDialog,
        dialogOpen,
        openDialog,
        closeDialog,
        selectTimeline,
        clearSelectedProject,
        selectedProjectId,
        selectedBlueprintId,
        selectBlueprintTab,
        connectedBlueprints,
        selectedProject,
        steps,
        form,
        rows,
        rowsLoaded,
        rowsHasNextPage,
        pendingRowIds: pendingRows.ids,
        pendingDoerChoiceIds: pendingDoerChoices.ids,
        loadMoreRows,
        prepareRowPreview,
        restoreFormSubmit,
        formSubmitRevision,
        resolvePoint,
        chooseDoer,
        uploadTaskFiles,
        saveRemarks,
        removeRow,
        deleteTaskAttachment,
        deleteFormPhoto,
        searchRows,
        getLinkProgress,
        getLinkNodeCount,
        getLinkFormData,
    };
}
