import { PipelineConflict } from 'features/pipelines/shared/service/PipelineService';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import dayjs from 'utils/dayjs';
import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import { repeatingPipelineSearchFields } from '@shared/pipeline-search';
import { isTempId } from 'features/pipelines/blueprints/series/BlueprintItem.model';
import { usePipelineSearch } from './usePipelineSearch';
import { useCallback, useState, useEffect, useMemo, useRef, startTransition } from 'react';
import type { RefObject } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useContentDialogServerErrors } from 'components';
import { applyPageResult, mergeById } from 'utils/pagination';
import {
    getCachedRepeating,
    cacheRepeatingItems,
    cacheRepeatingItem,
    removeCachedRepeating,
    reconcileCachedRepeating,
} from 'features/pipelines/repeating/series/Repeating.cache';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { RepeatingDialogPayload, RepeatingViewRecord } from 'features/pipelines/repeating/dialog/Repeating';
import { RepeatingService } from 'features/pipelines/repeating/service/RepeatingService';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { SearchFilters } from 'providers/LayoutProvider';
import type { ModuleId } from 'routes/NavigationContext';
import { replaceWithPendingItems, sortNewestFirst } from './PipelinesLayout.model';
import { failureMessage } from 'services/apiClient';

const searchRepeatingPage = async (...args: Parameters<typeof RepeatingService.search>) => {
    const { repeating, pagination } = await RepeatingService.search(...args);
    return { items: repeating, pagination };
};

export function usePipelinesRepeating({
    page,
    filters,
    projects,
    projectIdsBeingRemoved,
    ownerIdRef,
    ownerId,
    searchActive,
    reconciliationTick,
    pendingIds,
    mayViewBlueprint,
    markPending,
    clearPending,
    enqueue,
}: {
    page: ModuleId;
    filters: SearchFilters;
    projects: PipelineProjectData[];
    projectIdsBeingRemoved: ReadonlySet<string>;
    ownerIdRef: RefObject<string | null>;
    ownerId: string | null;
    searchActive: boolean;
    reconciliationTick: number;
    pendingIds: ReadonlySet<string>;
    mayViewBlueprint: (id: string) => boolean;
    markPending: (id: string) => void;
    clearPending: (id: string) => void;
    enqueue: (options: EnqueueOptions) => () => void;
}) {
    const { getEmployeeById } = useEmployeeContext();
    const [repeating, setRepeating] = useState<PipelineRepeatingData[]>([]);
    const [repeatingPage, setRepeatingPage] = useState(1);
    const [repeatingHasNext, setRepeatingHasNext] = useState(false);
    const repeatingFetchedRef = useRef(false);
    const hasFreshRepeatingRef = useRef(false);
    const pendingRepeatingTempIdsRef = useRef<string[]>([]);
    const pendingIdsRef = useRef(pendingIds);
    useEffect(() => {
        pendingIdsRef.current = pendingIds;
    }, [pendingIds]);

    const search = usePipelineSearch(
        searchRepeatingPage,
        filters.order,
        ownerId,
        page === 'PIPELINES' && searchActive,
        repeating,
        enqueue,
        reconciliationTick,
    );
    const repeatingSearchResults = search.result?.items;
    const seedRepeatingSearch = search.seedSource;

    const [repeatingPreviewId, setRepeatingPreviewId] = useState<string | null>(null);
    const [repeatingDialogOpen, setRepeatingDialogOpen] = useState(false);
    const [repeatingDialogMode, setRepeatingDialogMode] = useState<'edit' | 'view'>('edit');
    const [repeatingViewRecord, setRepeatingViewRecord] = useState<RepeatingViewRecord | null>(null);
    const [repeatingDialogCreateData, setRepeatingDialogCreateData] = useState<RepeatingDialogPayload | null>(null);
    const repeatingDialogServerErrors = useContentDialogServerErrors();

    useEffect(() => {
        if (!ownerIdRef.current) return;
        let cancelled = false;
        getCachedRepeating(ownerIdRef.current).then((cached) => {
            if (cancelled || hasFreshRepeatingRef.current || cached.length === 0) return;
            const ordered = sortNewestFirst(cached);
            startTransition(() => setRepeating(ordered));
        });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ownerIdRef.current]);

    const reconnectTick = useSocketReconnectTick();
    const listOrder = useRef(filters.order);
    useEffect(() => {
        listOrder.current = filters.order;
    }, [filters.order]);

    useEffect(() => {
        if (page !== 'PIPELINES') return;
        repeatingFetchedRef.current = true;
        let active = true;
        setRepeatingHasNext(false);

        RepeatingService.list(1, filters.order)
            .then((result) => {
                if (!active || ownerIdRef.current !== ownerId) return;
                hasFreshRepeatingRef.current = true;
                seedRepeatingSearch(result.repeating);
                startTransition(() => {
                    setRepeating((prev) => replaceWithPendingItems(prev, result.repeating, pendingIdsRef.current));
                    setRepeatingPage(result.pagination.current_page);
                    setRepeatingHasNext(result.pagination.has_next);
                });
                if (ownerId) {
                    if (result.pagination.has_next) void cacheRepeatingItems(ownerId, result.repeating);
                    else void reconcileCachedRepeating(ownerId, result.repeating);
                }
            })
            .catch((error) => {
                if (active) enqueue({ message: failureMessage(error, 'Failed to load repeating chaintasks') });
            });
        return () => {
            active = false;
        };
    }, [page, enqueue, reconnectTick, reconciliationTick, filters.order, ownerId, ownerIdRef, seedRepeatingSearch]);

    const handleLoadMoreRepeating = async () => {
        if (!repeatingHasNext) return;
        const result = await RepeatingService.list(repeatingPage + 1, filters.order);
        if (ownerIdRef.current !== ownerId || listOrder.current !== filters.order) return;
        seedRepeatingSearch(result.repeating);
        applyPageResult(
            setRepeating,
            setRepeatingPage,
            setRepeatingHasNext,
            result.repeating,
            result.pagination,
            'append',
        );
        if (ownerId) void cacheRepeatingItems(ownerId, result.repeating);
    };

    useSocketEvents(
        {
            'pipelines:repeating:create': ({ repeating: created }) => {
                if (!repeatingFetchedRef.current || !mayViewBlueprint(created.blueprint.id)) return;
                const pendingTempIds = pendingRepeatingTempIdsRef.current;
                setRepeating((prev) => {
                    if (prev.some((r) => r.id === created.id)) return prev;
                    const temp = prev.find(
                        (r) =>
                            pendingTempIds.includes(r.id) &&
                            r.name === created.name &&
                            r.project.id === created.project.id &&
                            r.frequency === created.frequency &&
                            dayjs(r.starts_at).isSame(created.starts_at),
                    );
                    if (!temp) return [created, ...prev];
                    if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, temp.id);
                    return prev.map((r) => (r.id === temp.id ? created : r));
                });
                if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, created);
            },

            'pipelines:repeating:modify': ({ repeating }) => {
                if (!mayViewBlueprint(repeating.blueprint.id)) return;
                setRepeating((prev) => prev.map((r) => (r.id === repeating.id ? repeating : r)));
                search.updateItems((items) => items.map((r) => (r.id === repeating.id ? repeating : r)));
                if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, repeating);
            },

            'pipelines:repeating:discontinue': ({ id }) => {
                setRepeating((prev) => prev.filter((r) => r.id !== id));
                search.updateItems((items) => items.filter((r) => r.id !== id));
                if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, id);
            },
        },
        [],
    );

    const openCreateRepeating = () => {
        setRepeatingPreviewId(null);
        setRepeatingDialogMode('edit');
        setRepeatingViewRecord(null);
        setRepeatingDialogCreateData(null);
        repeatingDialogServerErrors.clear();
        setRepeatingDialogOpen(true);
    };

    const openPreviewRepeating = (id: string) => {
        const target = repeating.find((r) => r.id === id) ?? repeatingSearchResults?.find((r) => r.id === id);
        if (!target) return;
        setRepeatingPreviewId(id);
        setRepeatingDialogMode('view');
        setRepeatingViewRecord({
            project_id: target.project.id,
            name: target.name,
            frequency: target.frequency,
            starts_at: target.starts_at,
        });
        setRepeatingDialogOpen(true);
    };

    const handleSaveRepeating = (payload: RepeatingDialogPayload) => {
        const project = projects.find((p) => p.id === payload.project_id);
        if (!project) return;

        const tempId = `temp_repeating_${Date.now()}`;
        const optimistic: PipelineRepeatingData = {
            id: tempId,
            blueprint: { id: project.blueprint.id, name: project.blueprint.name },
            project: { id: project.id, name: project.name },
            name: payload.name,
            frequency: payload.frequency,
            doer_ids: project.doer_ids,
            starts_at: payload.starts_at,
            created_at: new Date().toISOString(),
        };

        const startsToday = dayjs(payload.starts_at).isSame(dayjs(), 'day');
        const finishPreview = startsToday
            ? pipelinePreviewStore.stage(ownerId, { kind: 'newRepeat', id: tempId, repeat: optimistic })
            : () => {};
        if (startsToday) {
            setRepeating((prev) => [optimistic, ...prev]);
            markPending(tempId);
            pendingRepeatingTempIdsRef.current.push(tempId);
        }
        setRepeatingDialogOpen(false);

        enqueue({
            message: 'chaintask will be created',
            undo: true,
            onCommit: () =>
                RepeatingService.create({
                    project_id: payload.project_id,
                    name: payload.name,
                    frequency: payload.frequency,
                    starts_at: payload.starts_at,
                }).then(
                    (created) => {
                        finishPreview();
                        pendingRepeatingTempIdsRef.current = pendingRepeatingTempIdsRef.current.filter(
                            (t) => t !== tempId,
                        );
                        setRepeating((prev) => {
                            if (prev.some((r) => r.id === created.id)) return prev.filter((r) => r.id !== tempId);
                            if (!prev.some((r) => r.id === tempId)) return [created, ...prev];
                            return prev.map((r) => (r.id === tempId ? created : r));
                        });
                        clearPending(tempId);
                        if (ownerIdRef.current) {
                            void removeCachedRepeating(ownerIdRef.current, tempId);
                            void cacheRepeatingItem(ownerIdRef.current, created);
                        }
                    },
                    (err) => {
                        finishPreview();
                        pendingRepeatingTempIdsRef.current = pendingRepeatingTempIdsRef.current.filter(
                            (t) => t !== tempId,
                        );
                        setRepeating((prev) => prev.filter((r) => r.id !== tempId));
                        clearPending(tempId);
                        if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, tempId);
                        if (err instanceof PipelineConflict) return;
                        repeatingDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create repeating chaintask'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
                finishPreview();
                pendingRepeatingTempIdsRef.current = pendingRepeatingTempIdsRef.current.filter((t) => t !== tempId);
                setRepeating((prev) => prev.filter((r) => r.id !== tempId));
                clearPending(tempId);
                if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, tempId);
            },
            restore: () => {
                setRepeatingDialogCreateData(payload);
                setRepeatingDialogOpen(true);
                repeatingDialogServerErrors.restore();
            },
        });
    };

    const handleDiscontinueRepeating = (id: string) => {
        if (isTempId(id) || pendingIds.has(id)) return;
        const listed = repeating.find((r) => r.id === id);
        const searched = repeatingSearchResults?.find((r) => r.id === id);
        const target = listed ?? searched;
        if (!target) return;

        setRepeating((prev) => prev.filter((r) => r.id !== id));
        search.updateItems((items) => items.filter((r) => r.id !== id));
        const restore = () => {
            if (listed) setRepeating((prev) => mergeById(prev, [target]));
            if (searched) search.updateItems((items) => mergeById(items, [target]));
            if (listed && ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, target);
        };
        markPending(id);
        if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, id);

        enqueue({
            message: 'Chaintask will be discontinued',
            undo: true,
            onCommit: () => {
                return RepeatingService.discontinue(id).then(
                    () => clearPending(id),
                    (err) => {
                        restore();
                        clearPending(id);
                        enqueue({
                            message: failureMessage(err, 'Failed to discontinue repeating chaintask'),
                            immediate: true,
                        });
                    },
                );
            },
            onUndo: () => {
                restore();
                clearPending(id);
            },
        });
    };

    const forgetRepeatingOfProject = (projectId: string) => {
        setRepeating((prev) => prev.filter((r) => r.project.id !== projectId));
        search.updateItems((items) => items.filter((r) => r.project.id !== projectId));
    };

    const matchingRepeating = search.matchingItems;
    const currentRepeating = useMemo(() => {
        const keywords = searchKeywords(search.query);
        const nameById = new Map(projects.map((project) => [project.id, project.name]));
        const withProjectName = (item: PipelineRepeatingData): PipelineRepeatingData => {
            const name = nameById.get(item.project.id);
            return name !== undefined && name !== item.project.name
                ? { ...item, project: { ...item.project, name } }
                : item;
        };
        const matching = search.query
            ? matchingRepeating(
                  repeating,
                  (item) =>
                      keywords.length > 0 &&
                      matchesSearchFields(
                          keywords,
                          repeatingPipelineSearchFields(
                              withProjectName(item),
                              import.meta.env.VITE_TIMEZONE || 'UTC',
                              getEmployeeById,
                          ),
                      ),
                  new Set(pendingRepeatingTempIdsRef.current),
              )
            : repeating;
        const visible = matching.filter((item) => !projectIdsBeingRemoved.has(item.project.id)).map(withProjectName);
        return sortNewestFirst(visible, filters.order);
    }, [search.query, matchingRepeating, repeating, projectIdsBeingRemoved, projects, filters.order, getEmployeeById]);

    const submitSearch = search.searchNow;
    const searchRepeating = useCallback((term: string) => submitSearch(term, repeating), [submitSearch, repeating]);

    const currentRepeatingHasNext = search.query ? search.result?.pagination.has_next : repeatingHasNext;
    const currentLoadMoreRepeating = search.query ? search.loadMore : handleLoadMoreRepeating;

    return {
        searchRepeating,
        repeatingDialogOpen,
        repeatingPreviewId,
        setRepeatingDialogOpen,
        repeatingDialogMode,
        repeatingViewRecord,
        repeatingDialogCreateData,
        repeatingDialogServerErrors: repeatingDialogServerErrors.serverErrors,
        openCreateRepeating,
        openPreviewRepeating,
        handleSaveRepeating,
        handleDiscontinueRepeating,
        currentRepeating,
        forgetRepeatingOfProject,
        currentRepeatingHasNext,
        currentLoadMoreRepeating,
    };
}
