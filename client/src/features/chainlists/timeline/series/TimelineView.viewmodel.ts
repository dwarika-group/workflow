import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useIdSet } from 'hooks/useIdSet';
import {
    getCachedTimelineRows,
    cacheTimelineRows,
    cacheTimelineRow,
    removeCachedTimelineRow,
    reconcileCachedTimelineRows,
} from './TimelineView.cache';
import type { CachedTimelineRow } from './TimelineView.cache';
import { useToastContext } from 'providers/ToastProvider';
import { useHasWriteAccess } from 'providers/AuthProvider';
import { useCalendarContext } from 'providers/CalendarProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { socket } from 'services/socketClient';
import type { SocketChainlistTask } from 'services/socketClient';
import {
    ChainlistTimelineService,
    TimelineUnavailableError,
} from 'features/chainlists/shared/service/ChainlistTimelineService';
import { ChainlistService } from 'features/chainlists/shared/service/ChainlistService';
import { syncFileCache, primeFileCache } from 'features/chainlists/shared/utility/attachmentCache';
import { collectRowFileUrls } from 'features/chainlists/timeline/utility/rowAttachments';
import { mergeLinkFormData, negateFormFields } from 'features/chainlists/timeline/utility/formulaFields';
import { getCurrentCoordinates } from 'utils/geolocation';
import { buildLinkGraph, isReachableInGraph } from 'features/chainlists/timeline/utility/blueprintReachability';
import { insertTimelineRow, sortTimelineRows } from 'features/chainlists/timeline/utility/rowOrder';
import type { FormFieldConfig } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { BlueprintRows, NewRowEvent, TaskRow, TimelineViewModelInput } from './TimelineView.types';
import type {
    DoerChoice,
    PointResolution,
    RowFormField,
    RowFormFieldInput,
    TaskAttachment,
} from 'features/chainlists/shared/series/Task.types';
import { useTimelineSelection } from './useTimelineSelection';
import { useTimelineFormSettings } from './useTimelineFormSettings';
import { estimateChosenDoerPlannedAt } from './TimelineView.model';
import type { OfficeCalendarInput } from 'utils/officeCalendar';

interface RowsBucket {
    rows: TaskRow[];
    page: number;
    hasNext: boolean;
}

type BucketsByProject = Record<string, Record<string, RowsBucket>>;

const EMPTY_ROWS: TaskRow[] = [];
const EMPTY_FORM: FormFieldConfig[] = [];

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
    blueprint_id: string,
    row: TaskRow,
    order: 'NEWEST' | 'OLDEST',
): Record<string, RowsBucket> => {
    const bucket = prev[blueprint_id] ?? { rows: [], page: 1, hasNext: false };
    const exists = bucket.rows.some((r) => r.id === row.id);
    const nextRows = exists
        ? bucket.rows.map((r) => (r.id === row.id ? row : r))
        : insertTimelineRow(bucket.rows, row, order);
    return { ...prev, [blueprint_id]: { ...bucket, rows: nextRows } };
};

export function useTimelineViewModel({
    initialProjectId,
    projects,
    setProjects,
    blueprints,
    filters,
    currentEmployeeId,
    onTimelineUnavailable,
}: TimelineViewModelInput) {
    const { page } = useNavigationContext();
    const hasWriteAccess = useHasWriteAccess('CHAINLISTS');
    const { enqueue } = useToastContext();
    const { closedWeekdays, closedDates, leaveDates } = useCalendarContext();
    const { getEmployeeById } = useEmployeeContext();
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
        projects,
        blueprints,
        canWrite: hasWriteAccess,
        currentEmployeeId,
    });

    const {
        formSubmitDialogOpen,
        setFormSubmitDialogOpen,
        formSubmitInitialData,
        setFormSubmitInitialData,
        openFormSubmitDialog,
        closeFormSubmitDialog,
        formSettingsDialogOpen,
        formSettingsDialogBlueprintId,
        pendingFormSettingBlueprintIds,
        openFormSettingsDialog,
        closeFormSettingsDialog,
        internalFormEnabled,
        formSettingsDialogValue,
        formSettingForceEnable,
        updateFormSetting,
    } = useTimelineFormSettings({ selectedProjectId, selectedProject, selectedBlueprintId, setProjects, enqueue });

    const [rowsByProject, setRowsByProject] = useState<BucketsByProject>({});
    const [searchResults, setSearchResults] = useState<Record<string, RowsBucket> | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const pendingRows = useIdSet();
    const markRowPending = pendingRows.add;
    const clearRowPending = pendingRows.remove;
    const pendingDoerChoices = useIdSet();
    const markDoerChoicePending = pendingDoerChoices.add;
    const clearDoerChoicePending = pendingDoerChoices.remove;
    const pendingRowTempIdsRef = useRef<string[]>([]);
    const pendingDeletedRowsRef = useRef<Map<string, { blueprintId: string; row: TaskRow }>>(new Map());
    const pendingResolvesRef = useRef<Map<string, { cancelled: boolean; settle: () => void }>>(new Map());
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

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedProjectIdsRef.current.clear();
    }, [reconnectTick]);

    const handleListRowsFailure = (projectId: string, error: unknown) => {
        if (error instanceof TimelineUnavailableError) {
            if (selectedProjectIdRef.current === projectId) clearSelectedProject();
            onTimelineUnavailable(projectId);
        }
        enqueue({ message: 'Failed to load timeline' });
    };

    useEffect(() => {
        if (page !== 'CHAINLISTS' || !selectedProjectId || fetchedProjectIdsRef.current.has(selectedProjectId)) return;
        const projectId = selectedProjectId;
        fetchedProjectIdsRef.current.add(projectId);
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
        ChainlistTimelineService.listRows(projectId, filters.order, filters.year)
            .then((blueprints) => {
                startTransition(() => setRowsByProject((prev) => ({ ...prev, [projectId]: toBucketMap(blueprints) })));
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const b of blueprints) {
                        void reconcileCachedTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        primeFileCache(b.rows.flatMap(collectRowFileUrls), ownerId);
                    }
                }
            })
            .catch((error: unknown) => {
                fetchedProjectIdsRef.current.delete(projectId);
                handleListRowsFailure(projectId, error);
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, selectedProjectId, enqueue, reconnectTick]);

    const filtersInitializedRef = useRef(false);
    useEffect(() => {
        if (!filtersInitializedRef.current) {
            filtersInitializedRef.current = true;
            return;
        }
        if (page !== 'CHAINLISTS' || !selectedProjectId || !fetchedProjectIdsRef.current.has(selectedProjectId)) return;
        const projectId = selectedProjectId;
        if (searchQuery) {
            ChainlistTimelineService.searchRows(projectId, searchQuery, filters.order, filters.year)
                .then((blueprints) => setSearchResults(toBucketMap(blueprints)))
                .catch(() => enqueue({ message: 'Search failed' }));
            return;
        }
        ChainlistTimelineService.listRows(projectId, filters.order, filters.year)
            .then((blueprints) => {
                startTransition(() => setRowsByProject((prev) => ({ ...prev, [projectId]: toBucketMap(blueprints) })));
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const b of blueprints) {
                        void reconcileCachedTimelineRows(ownerId, projectId, b.blueprint_id, b.rows);
                        primeFileCache(b.rows.flatMap(collectRowFileUrls), ownerId);
                    }
                }
            })
            .catch((error: unknown) => handleListRowsFailure(projectId, error));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, filters.year]);

    const searchRows = (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => {
        if (!selectedProjectId) return;
        const trimmed = q.trim();
        if (!trimmed) {
            setSearchResults(null);
            setSearchQuery('');
            return;
        }
        setSearchQuery(trimmed);
        ChainlistTimelineService.searchRows(selectedProjectId, trimmed, order, year)
            .then((blueprints) => setSearchResults(toBucketMap(blueprints)))
            .catch(() => enqueue({ message: 'Search failed' }));
    };

    const loadMoreForBlueprint = async (projectId: string, blueprintId: string) => {
        const bucket = searchQuery ? searchResults?.[blueprintId] : rowsByProject[projectId]?.[blueprintId];
        if (!bucket?.hasNext) return;
        try {
            const result = searchQuery
                ? await ChainlistTimelineService.searchMoreRows(
                      projectId,
                      blueprintId,
                      searchQuery,
                      bucket.page + 1,
                      filters.order,
                      filters.year,
                  )
                : await ChainlistTimelineService.listMoreRows(
                      projectId,
                      blueprintId,
                      bucket.page + 1,
                      filters.order,
                      filters.year,
                  );
            const merged: RowsBucket = {
                rows: [...bucket.rows, ...result.rows],
                page: result.pagination.current_page,
                hasNext: result.pagination.has_next,
            };
            if (searchQuery) setSearchResults((prev) => (prev ? { ...prev, [blueprintId]: merged } : prev));
            else {
                setRowsByProject((prev) => ({ ...prev, [projectId]: { ...prev[projectId], [blueprintId]: merged } }));
                if (ownerIdRef.current) {
                    void cacheTimelineRows(ownerIdRef.current, projectId, blueprintId, result.rows);
                    primeFileCache(result.rows.flatMap(collectRowFileUrls), ownerIdRef.current);
                }
            }
        } catch {
            enqueue({ message: 'Failed to load more rows' });
        }
    };

    const loadMoreRows = async () => {
        if (!selectedProjectId || !selectedBlueprintId) return;
        const projectId = selectedProjectId;
        await Promise.all(connectedBlueprints.map((b) => loadMoreForBlueprint(projectId, b.id)));
    };

    useSocketEvents(
        {
            'chainlists:timeline:row:create': ({ project_id, blueprint_id, row }) => {
                if (!fetchedProjectIdsRef.current.has(project_id)) return;
                const pendingTempIds = pendingRowTempIdsRef.current;
                setRowsByProject((prev) => {
                    const rows = prev[project_id]?.[blueprint_id]?.rows ?? [];
                    const tempId = rows.some((r) => r.id === row.id)
                        ? undefined
                        : pendingTempIds.find((id) => rows.some((r) => r.id === id));
                    return tempId
                        ? replaceTempRow(prev, { project_id, blueprint_id, row }, tempId, filtersRef.current.order)
                        : applyRowUpsert(prev, { project_id, blueprint_id, row }, filtersRef.current.order);
                });
                if (project_id === selectedProjectIdRef.current) {
                    setSearchResults((prev) =>
                        prev ? applySearchRowUpsert(prev, blueprint_id, row, filtersRef.current.order) : prev,
                    );
                }
                if (ownerIdRef.current) {
                    void cacheTimelineRow(ownerIdRef.current, project_id, blueprint_id, row);
                    primeFileCache(collectRowFileUrls(row), ownerIdRef.current);
                }
            },

            'chainlists:timeline:task:resolve': ({ project_id, tasks }) => {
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
                if (ownerIdRef.current) {
                    const ownerId = ownerIdRef.current;
                    for (const { blueprintId, previous, row } of touched) {
                        void cacheTimelineRow(ownerId, project_id, blueprintId, row);
                        syncFileCache(collectRowFileUrls(previous), collectRowFileUrls(row), ownerId);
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
                        prev ? applySearchRowUpsert(prev, blueprint_id, row, filtersRef.current.order) : prev,
                    );
                }
                if (ownerIdRef.current) {
                    void cacheTimelineRow(ownerIdRef.current, project_id, blueprint_id, row);
                    syncFileCache(
                        previousRow && collectRowFileUrls(previousRow),
                        collectRowFileUrls(row),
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
                    if (removedRow) syncFileCache(collectRowFileUrls(removedRow), [], ownerIdRef.current);
                }
            },
        },
        [],
    );

    const addOptimisticStepPlaceholder = (blueprintId: string, tempStepId: string) => {
        const graph = buildLinkGraph(blueprints);
        const projectIds = new Set(
            projects.filter((p) => isReachableInGraph(graph, p.blueprint.id, blueprintId)).map((p) => p.id),
        );
        if (projectIds.size === 0) return;
        setRowsByProject((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const projectId of projectIds) {
                const buckets = next[projectId];
                const bucket = buckets?.[blueprintId];
                if (!bucket) continue;
                const updatedRows = bucket.rows.map((row) => {
                    if (row.points.some((p) => p.step_id === tempStepId)) return row;
                    changed = true;
                    return {
                        ...row,
                        points: [
                            ...row.points,
                            {
                                id: tempStepId,
                                step_id: tempStepId,
                                blueprint_id: blueprintId,
                                planned_at: null,
                                resolution: null,
                                resolved_at: null,
                                attachments: [],
                                remarks: null,
                                chosen_doer_id: null,
                                linked_row_id: null,
                                link_serial_number: null,
                                link_form_data: null,
                            },
                        ],
                    };
                });
                next[projectId] = { ...buckets, [blueprintId]: { ...bucket, rows: updatedRows } };
            }
            return changed ? next : prev;
        });
    };

    const removeStepPlaceholder = (tempStepId: string) => {
        setRowsByProject((prev) => {
            let changed = false;
            const next = { ...prev };
            for (const [projectId, buckets] of Object.entries(next)) {
                let bucketsChanged = false;
                const nextBuckets = { ...buckets };
                for (const [blueprintId, bucket] of Object.entries(buckets)) {
                    if (!bucket.rows.some((row) => row.points.some((p) => p.step_id === tempStepId))) continue;
                    nextBuckets[blueprintId] = {
                        ...bucket,
                        rows: bucket.rows.map((row) => ({
                            ...row,
                            points: row.points.filter((p) => p.step_id !== tempStepId),
                        })),
                    };
                    bucketsChanged = true;
                }
                if (bucketsChanged) {
                    next[projectId] = nextBuckets;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    };

    const formSettingsDialogForm: FormFieldConfig[] = useMemo(
        () =>
            formSettingsDialogBlueprintId
                ? (blueprints.find((b) => b.id === formSettingsDialogBlueprintId)?.form ?? EMPTY_FORM)
                : EMPTY_FORM,
        [formSettingsDialogBlueprintId, blueprints],
    );

    const activeBucket = selectedBlueprintId
        ? searchQuery
            ? searchResults?.[selectedBlueprintId]
            : selectedProjectId
              ? rowsByProject[selectedProjectId]?.[selectedBlueprintId]
              : undefined
        : undefined;
    const rows = activeBucket?.rows ?? EMPTY_ROWS;
    const rowsLoaded = activeBucket !== undefined;
    const rowsHasNextPage = activeBucket?.hasNext ?? false;

    const addRow = useCallback(
        (formData: RowFormFieldInput[]) => {
            if (!selectedProjectId || !selectedBlueprintId || steps.length === 0) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;

            const removeOptimisticRow = (tempId: string) => {
                pendingRowTempIdsRef.current = pendingRowTempIdsRef.current.filter((t) => t !== tempId);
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
            const typeByLabel = new Map(form.map((f) => [f.label, f.type]));
            const serialField = formData.find((f) => typeByLabel.get(f.label) === 'serial');
            const serialFromField =
                serialField && typeof serialField.data === 'string' && /^\d+$/.test(serialField.data)
                    ? Number(serialField.data)
                    : null;
            const nextSerial =
                serialFromField ?? existingRows.reduce((max, r) => Math.max(max, r.serial_number), 0) + 1;
            const optimisticRow: TaskRow = {
                id: tempId,
                serial_number: nextSerial,
                form_data: formData
                    .filter((f) => typeByLabel.get(f.label) !== 'serial')
                    .map((f) => ({
                        label: f.label,
                        data: f.data,
                        type: typeByLabel.get(f.label) ?? 'text',
                    })),
                created_at: new Date().toISOString(),
                points: steps.map((step) => ({
                    id: `${tempId}_${step.id}`,
                    step_id: step.id,
                    blueprint_id: blueprintId,
                    planned_at: null,
                    resolution: null,
                    resolved_at: null,
                    attachments: [],
                    remarks: null,
                    chosen_doer_id: null,
                    linked_row_id: null,
                    link_serial_number: null,
                    link_form_data: null,
                })),
            };

            setRowsByProject((prev) =>
                applyRowUpsert(
                    prev,
                    { project_id: projectId, blueprint_id: blueprintId, row: optimisticRow },
                    filtersRef.current.order,
                ),
            );
            pendingRowTempIdsRef.current.push(tempId);
            markRowPending(tempId);
            if (ownerIdRef.current) void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, optimisticRow);

            enqueue({
                message: 'Form will be submitted',
                undo: true,
                onCommit: () => {
                    clearRowPending(tempId);
                    return ChainlistTimelineService.createRow(projectId, blueprintId, formData).then(
                        ({ row }) => {
                            pendingRowTempIdsRef.current = pendingRowTempIdsRef.current.filter((t) => t !== tempId);
                            setRowsByProject((prev) =>
                                replaceTempRow(
                                    prev,
                                    { project_id: projectId, blueprint_id: blueprintId, row },
                                    tempId,
                                    filtersRef.current.order,
                                ),
                            );
                            if (ownerIdRef.current) void removeCachedTimelineRow(ownerIdRef.current, tempId);
                        },
                        (err) => {
                            removeOptimisticRow(tempId);
                            enqueue({
                                message: err instanceof Error ? err.message : 'Failed to create row',
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => removeOptimisticRow(tempId),
                restore: () => {
                    selectTimeline(projectId);
                    selectBlueprintTab(blueprintId);
                    setFormSubmitInitialData(formData);
                    setFormSubmitDialogOpen(true);
                },
            });
        },
        [
            selectedProjectId,
            selectedBlueprintId,
            steps,
            form,
            rowsByProject,
            enqueue,
            markRowPending,
            clearRowPending,
            selectTimeline,
            selectBlueprintTab,
            setFormSubmitInitialData,
            setFormSubmitDialogOpen,
        ],
    );

    const uploadTaskFiles = useCallback(
        async (taskId: string, files: File[]) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            try {
                const task = await ChainlistService.uploadTaskFilesGrouped(
                    projectId,
                    taskId,
                    files,
                    ownerIdRef.current,
                );
                let updatedRow: TaskRow | undefined;
                setRowsByProject((prev) => {
                    const buckets = prev[projectId];
                    const bucket = buckets?.[blueprintId];
                    if (!bucket) return prev;
                    const updatedRows = bucket.rows.map((row) => {
                        if (!row.points.some((point) => point.id === task.id)) return row;
                        updatedRow = {
                            ...row,
                            points: row.points.map((point) => (point.id === task.id ? task : point)),
                        };
                        return updatedRow;
                    });
                    return { ...prev, [projectId]: { ...buckets, [blueprintId]: { ...bucket, rows: updatedRows } } };
                });
                if (ownerIdRef.current && updatedRow)
                    void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, updatedRow);
            } catch (error) {
                enqueue({ message: error instanceof Error ? error.message : 'Failed to upload files' });
            }
        },
        [selectedProjectId, selectedBlueprintId, enqueue],
    );

    const saveRemarks = useCallback(
        async (taskId: string, remarks: string) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            try {
                const task = await ChainlistService.updateTaskRemarks(projectId, taskId, remarks);
                let updatedRow: TaskRow | undefined;
                setRowsByProject((prev) => {
                    const buckets = prev[projectId];
                    const bucket = buckets?.[blueprintId];
                    if (!bucket) return prev;
                    const updatedRows = bucket.rows.map((row) => {
                        if (!row.points.some((point) => point.id === task.id)) return row;
                        updatedRow = {
                            ...row,
                            points: row.points.map((point) => (point.id === task.id ? task : point)),
                        };
                        return updatedRow;
                    });
                    return { ...prev, [projectId]: { ...buckets, [blueprintId]: { ...bucket, rows: updatedRows } } };
                });
                if (ownerIdRef.current && updatedRow)
                    void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, updatedRow);
            } catch (error) {
                enqueue({ message: error instanceof Error ? error.message : 'Failed to save remarks' });
            }
        },
        [selectedProjectId, selectedBlueprintId, enqueue],
    );

    const removeRow = useCallback(
        (rowId: string) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const previousRow = rowsByProject[projectId]?.[blueprintId]?.rows.find((r) => r.id === rowId);
            if (!previousRow) return;

            const applyRemoval = () => {
                setRowsByProject((prev) => {
                    const buckets = prev[projectId];
                    const bucket = buckets?.[blueprintId];
                    if (!bucket) return prev;
                    return {
                        ...prev,
                        [projectId]: {
                            ...buckets,
                            [blueprintId]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== rowId) },
                        },
                    };
                });
                setSearchResults((prev) => {
                    if (!prev) return prev;
                    const bucket = prev[blueprintId];
                    if (!bucket) return prev;
                    return { ...prev, [blueprintId]: { ...bucket, rows: bucket.rows.filter((r) => r.id !== rowId) } };
                });
                if (ownerIdRef.current) void removeCachedTimelineRow(ownerIdRef.current, rowId);
            };
            const restoreRow = () => {
                pendingDeletedRowsRef.current.delete(rowId);
                setRowsByProject((prev) =>
                    applyRowUpsert(
                        prev,
                        { project_id: projectId, blueprint_id: blueprintId, row: previousRow },
                        filtersRef.current.order,
                    ),
                );
                setSearchResults((prev) =>
                    prev ? applySearchRowUpsert(prev, blueprintId, previousRow, filtersRef.current.order) : prev,
                );
                if (ownerIdRef.current) void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, previousRow);
            };

            pendingDeletedRowsRef.current.set(rowId, { blueprintId, row: previousRow });
            applyRemoval();

            enqueue({
                message: 'Entry will be deleted',
                undo: true,
                onCommit: () => {
                    pendingDeletedRowsRef.current.delete(rowId);
                    ChainlistTimelineService.removeRow(projectId, rowId).catch((error) => {
                        restoreRow();
                        enqueue({
                            message: error instanceof Error ? error.message : 'Failed to remove row',
                            immediate: true,
                        });
                    });
                },
                onUndo: restoreRow,
            });
        },
        [selectedProjectId, selectedBlueprintId, rowsByProject, enqueue],
    );

    const resolvePoint = useCallback(
        async (rowId: string, pointIndex: number, resolution: PointResolution) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const task = rowsByProject[projectId]?.[blueprintId]?.rows.find((r) => r.id === rowId)?.points[pointIndex];
            if (!task) return;

            let lat: number | undefined;
            let lng: number | undefined;
            const step = steps.find((s) => s.id === task.step_id);
            if (step?.setting_record_location) {
                try {
                    const coords = await getCurrentCoordinates();
                    lat = coords.lat;
                    lng = coords.lng;
                } catch (error) {
                    enqueue({ message: error instanceof Error ? error.message : 'Failed to get your location' });
                    return;
                }
            }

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
                });

            applyResolution(resolution);
            broadcastResolution({ ...task, resolution, resolved_at: new Date().toISOString() });

            const pendingResolve = { cancelled: false, settle: () => {} };
            pendingResolvesRef.current.set(task.id, pendingResolve);

            const dismiss = enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () => {
                    if (pendingResolve.cancelled) return;
                    return ChainlistService.resolveTask(projectId, task.id, resolution, lat, lng).then(
                        ({ tasks, newRows, modifiedRow }) => {
                            pendingResolvesRef.current.delete(task.id);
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
                                        [projectId]: { ...buckets, [blueprintId]: { ...bucket, rows: updatedRows } },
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
                                    void cacheTimelineRow(ownerId, newRow.project_id, newRow.blueprint_id, newRow.row);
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
                                message: error instanceof Error ? error.message : 'Failed to resolve step',
                                immediate: true,
                            });
                        },
                    );
                },
                onUndo: () => {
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
            const row = rowsByProject[projectId]?.[blueprintId]?.rows.find((r) => r.id === rowId);
            const task = row?.points[pointIndex];
            if (!row || !task) return;

            const previousChosenDoerId = task.chosen_doer_id;
            const previousPlannedAt = task.planned_at;
            const previousResolution = task.resolution;
            const step = steps.find((s) => s.id === task.step_id);
            const isSkip = doerChoice.choice === 'SKIP';
            const nextPlannedAt = !isSkip
                ? step
                    ? estimateChosenDoerPlannedAt({
                          step,
                          steps,
                          points: row.points,
                          formData: row.form_data,
                          calendar: officeCalendar,
                          getStartTime: (id) => getEmployeeById(id)?.start_time,
                      })
                    : new Date().toISOString()
                : previousPlannedAt;
            const applyChosenDoer = (
                nextDoerId: string | null,
                nextPlannedAt: string | null,
                nextResolution: PointResolution | null,
            ) => {
                let updatedRow: TaskRow | undefined;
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
                                rows: bucket.rows.map((row) => {
                                    if (row.id !== rowId) return row;
                                    updatedRow = {
                                        ...row,
                                        points: row.points.map((point, i) =>
                                            i === pointIndex
                                                ? {
                                                      ...point,
                                                      chosen_doer_id: nextDoerId,
                                                      planned_at: nextPlannedAt,
                                                      resolution: nextResolution,
                                                  }
                                                : point,
                                        ),
                                    };
                                    return updatedRow;
                                }),
                            },
                        },
                    };
                });
                if (ownerIdRef.current && updatedRow)
                    void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, updatedRow);
            };

            applyChosenDoer(
                doerChoice.choice === 'DOER' ? doerChoice.employee_id : null,
                nextPlannedAt,
                isSkip ? 'CANCELLED' : null,
            );
            markDoerChoicePending(task.id);

            enqueue({
                message:
                    doerChoice.choice === 'DOER'
                        ? 'Doer will be assigned'
                        : doerChoice.choice === 'EVERYONE'
                          ? 'Step will be assigned to everyone'
                          : 'Step will be skipped',
                undo: true,
                onCommit: () =>
                    ChainlistService.chooseTaskDoer(projectId, task.id, doerChoice).then(
                        ({ tasks, newRows, modifiedRow }) => {
                            clearDoerChoicePending(task.id);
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
                                        [projectId]: { ...buckets, [blueprintId]: { ...bucket, rows: updatedRows } },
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
                                    void cacheTimelineRow(ownerId, newRow.project_id, newRow.blueprint_id, newRow.row);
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
                            applyChosenDoer(previousChosenDoerId, previousPlannedAt, previousResolution);
                            enqueue({
                                message: error instanceof Error ? error.message : 'Failed to assign doer',
                                immediate: true,
                            });
                        },
                    ),
                onUndo: () => {
                    clearDoerChoicePending(task.id);
                    applyChosenDoer(previousChosenDoerId, previousPlannedAt, previousResolution);
                },
            });
        },
        [
            selectedProjectId,
            selectedBlueprintId,
            rowsByProject,
            steps,
            officeCalendar,
            getEmployeeById,
            markDoerChoicePending,
            clearDoerChoicePending,
            enqueue,
        ],
    );

    const deleteTaskAttachment = useCallback(
        (taskId: string, url: string) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const previousAttachments = (rowsByProject[projectId]?.[blueprintId]?.rows ?? [])
                .flatMap((row) => row.points)
                .find((point) => point.id === taskId)?.attachments;
            if (!previousAttachments) return;

            const target = previousAttachments.find(
                (a): a is Extract<TaskAttachment, { type: 'photo' | 'document' }> =>
                    a.type !== 'location' && a.url === url,
            );
            if (!target) return;

            const applyAttachments = (attachments: TaskAttachment[]) => {
                let updatedRow: TaskRow | undefined;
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
                                rows: bucket.rows.map((row) => {
                                    if (!row.points.some((point) => point.id === taskId)) return row;
                                    updatedRow = {
                                        ...row,
                                        points: row.points.map((point) =>
                                            point.id === taskId ? { ...point, attachments } : point,
                                        ),
                                    };
                                    return updatedRow;
                                }),
                            },
                        },
                    };
                });
                if (ownerIdRef.current && updatedRow)
                    void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, updatedRow);
            };

            applyAttachments(previousAttachments.filter((a) => a.type === 'location' || a.url !== url));

            const isDocument = target.type === 'document';
            const type = target.type;
            enqueue({
                message: isDocument ? 'Document will be removed' : 'Photo will be removed',
                undo: true,
                onCommit: () => {
                    ChainlistService.removeTaskAttachment(projectId, taskId, type, url, ownerIdRef.current).catch(
                        (error: unknown) => {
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
                        },
                    );
                },
                onUndo: () => applyAttachments(previousAttachments),
            });
        },
        [selectedProjectId, selectedBlueprintId, rowsByProject, enqueue],
    );

    const deleteFormPhoto = useCallback(
        (rowId: string, type: 'photo' | 'document', url: string) => {
            if (!selectedProjectId || !selectedBlueprintId) return;
            const projectId = selectedProjectId;
            const blueprintId = selectedBlueprintId;
            const formFieldType = type === 'document' ? 'documents' : 'photos';
            const field = (rowsByProject[projectId]?.[blueprintId]?.rows ?? [])
                .find((row) => row.id === rowId)
                ?.form_data.find((f) => f.type === formFieldType);
            const previousUrls = Array.isArray(field?.data) ? field.data : [];
            if (!previousUrls.includes(url)) return;

            const applyUrls = (urls: string[]) => {
                let updatedRow: TaskRow | undefined;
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
                                rows: bucket.rows.map((row) => {
                                    if (row.id !== rowId) return row;
                                    updatedRow = {
                                        ...row,
                                        form_data: row.form_data.map((f) =>
                                            f.type === formFieldType ? { ...f, data: urls } : f,
                                        ),
                                    };
                                    return updatedRow;
                                }),
                            },
                        },
                    };
                });
                if (ownerIdRef.current && updatedRow)
                    void cacheTimelineRow(ownerIdRef.current, projectId, blueprintId, updatedRow);
            };

            applyUrls(previousUrls.filter((u) => u !== url));

            enqueue({
                message: type === 'document' ? 'Document will be removed' : 'Photo will be removed',
                undo: true,
                onCommit: () => {
                    ChainlistService.removeRowAttachment(projectId, rowId, type, url, ownerIdRef.current).catch(
                        (error: unknown) => {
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
                        },
                    );
                },
                onUndo: () => applyUrls(previousUrls),
            });
        },
        [selectedProjectId, selectedBlueprintId, rowsByProject, enqueue],
    );

    const getLinkProgress = useCallback(
        (targetBlueprintId: string, linkedRowId: string | null): { done: number; total: number } => {
            const row =
                linkedRowId && selectedProjectId
                    ? rowsByProject[selectedProjectId]?.[targetBlueprintId]?.rows.find((r) => r.id === linkedRowId)
                    : undefined;
            const targetSteps = blueprints.find((b) => b.id === targetBlueprintId)?.steps ?? [];
            const utilityStepIds = new Set(targetSteps.filter((s) => s.setting_utility_mode).map((s) => s.id));
            if (row) {
                const points = row.points.filter((p) => !utilityStepIds.has(p.step_id));
                return { done: points.filter((p) => p.resolution !== null).length, total: points.length };
            }
            return { done: 0, total: targetSteps.length - utilityStepIds.size };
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
            const pendingRemoves = [...pendingDeletedRowsRef.current.values()]
                .filter(
                    ({ blueprintId, row }) => blueprintId === targetBlueprintId && row.serial_number === serialNumber,
                )
                .map(({ row }) => row);
            const withAdds = pendingAdds.reduce((acc, r) => mergeLinkFormData(acc, r.form_data), confirmed);
            return pendingRemoves.reduce((acc, r) => mergeLinkFormData(acc, negateFormFields(r.form_data)), withAdds);
        },
        [selectedProjectId, rowsByProject, pendingRows.ids],
    );

    return {
        dialogOpen,
        openDialog,
        closeDialog,
        selectTimeline,
        clearSelectedProject,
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
        addRow,
        resolvePoint,
        chooseDoer,
        uploadTaskFiles,
        saveRemarks,
        removeRow,
        addOptimisticStepPlaceholder,
        removeStepPlaceholder,
        deleteTaskAttachment,
        deleteFormPhoto,
        searchRows,
        getLinkProgress,
        getLinkNodeCount,
        getLinkFormData,
        formSubmitDialogOpen,
        formSubmitInitialData,
        openFormSubmitDialog,
        closeFormSubmitDialog,
        formSettingsDialogOpen,
        formSettingsDialogBlueprintId,
        formSettingsDialogForm,
        internalFormEnabled,
        formSettingsDialogValue,
        formSettingForceEnable,
        pendingFormSettingBlueprintIds,
        openFormSettingsDialog,
        closeFormSettingsDialog,
        updateFormSetting,
    };
}
