import { matchesSearch, searchKeywords } from 'utils/searchKeywords';
import { useState, useEffect, useMemo, useRef, startTransition } from 'react';
import type { RefObject } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useContentDialogServerErrors } from 'components';
import { applyPageResult, jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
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
import type { RepeatingSearchState } from './PipelinesLayout.types';
import { sortNewestFirst } from './PipelinesLayout.model';
import { failureMessage } from 'services/apiClient';

export function usePipelinesRepeating({
    page,
    filters,
    projects,
    projectIdsBeingRemoved,
    ownerIdRef,
    markPending,
    clearPending,
    enqueue,
}: {
    page: ModuleId;
    filters: SearchFilters;
    projects: PipelineProjectData[];
    projectIdsBeingRemoved: ReadonlySet<string>;
    ownerIdRef: RefObject<string | null>;
    markPending: (id: string) => void;
    clearPending: (id: string) => void;
    enqueue: (options: EnqueueOptions) => () => void;
}) {
    const [repeating, setRepeating] = useState<PipelineRepeatingData[]>([]);
    const [repeatingPage, setRepeatingPage] = useState(1);
    const [repeatingHasNext, setRepeatingHasNext] = useState(false);
    const repeatingFetchedRef = useRef(false);
    const hasFreshRepeatingRef = useRef(false);
    const pendingRepeatingTempIdsRef = useRef<string[]>([]);

    const [repeatingSearchResults, setRepeatingSearchResults] = useState<RepeatingSearchState | null>(null);
    const [repeatingSearchQuery, setRepeatingSearchQuery] = useState('');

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
    useEffect(() => {
        repeatingFetchedRef.current = false;
    }, [reconnectTick]);

    useEffect(() => {
        if (page !== 'PIPELINES' || repeatingFetchedRef.current) return;
        repeatingFetchedRef.current = true;

        RepeatingService.list(1)
            .then((result) => {
                hasFreshRepeatingRef.current = true;
                const ordered = sortNewestFirst(result.repeating);
                startTransition(() => {
                    setRepeating((prev) => replaceByIdStable(prev, ordered, jsonEqual));
                    setRepeatingPage(result.pagination.current_page);
                    setRepeatingHasNext(result.pagination.has_next);
                });
                if (ownerIdRef.current) void reconcileCachedRepeating(ownerIdRef.current, result.repeating);
            })
            .catch((error) => {
                repeatingFetchedRef.current = false;
                enqueue({ message: failureMessage(error, 'Failed to load repeating chaintasks') });
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, enqueue, reconnectTick]);

    useEffect(() => {
        if (!repeatingSearchQuery || page !== 'PIPELINES') return;
        const ownerId = ownerIdRef.current;
        RepeatingService.search(repeatingSearchQuery, 1, filters.order, filters.year)
            .then((result) => {
                if (ownerIdRef.current !== ownerId) return;
                if (ownerId) void cacheRepeatingItems(ownerId, result.repeating);
                setRepeatingSearchResults({
                    repeating: result.repeating,
                    page: 1,
                    hasNext: result.pagination.has_next,
                });
            })
            .catch((error) => enqueue({ message: failureMessage(error, 'Search request failed') }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filters.order, filters.year]);

    const handleLoadMoreRepeating = async () => {
        if (!repeatingHasNext) return;
        const result = await RepeatingService.list(repeatingPage + 1);
        applyPageResult(
            setRepeating,
            setRepeatingPage,
            setRepeatingHasNext,
            result.repeating,
            result.pagination,
            'append',
        );
        if (ownerIdRef.current) void cacheRepeatingItems(ownerIdRef.current, result.repeating);
    };

    const handleSearchLoadMoreRepeating = async () => {
        if (!repeatingSearchResults?.hasNext) return;
        const nextPage = repeatingSearchResults.page + 1;
        const ownerId = ownerIdRef.current;
        const result = await RepeatingService.search(repeatingSearchQuery, nextPage, filters.order, filters.year);
        if (ownerIdRef.current !== ownerId) return;
        if (ownerId) void cacheRepeatingItems(ownerId, result.repeating);
        setRepeatingSearchResults((prev) =>
            !prev
                ? prev
                : {
                      repeating: mergeById(prev.repeating, result.repeating),
                      page: result.pagination.current_page,
                      hasNext: result.pagination.has_next,
                  },
        );
    };

    useSocketEvents(
        {
            'pipelines:repeating:create': ({ repeating: created }) => {
                if (!repeatingFetchedRef.current) return;
                const pendingTempIds = pendingRepeatingTempIdsRef.current;
                setRepeating((prev) => {
                    if (prev.some((r) => r.id === created.id)) return prev;
                    const temp = prev.find(
                        (r) =>
                            pendingTempIds.includes(r.id) &&
                            r.name === created.name &&
                            r.project.id === created.project.id,
                    );
                    if (!temp) return [created, ...prev];
                    if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, temp.id);
                    return prev.map((r) => (r.id === temp.id ? created : r));
                });
                if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, created);
            },

            'pipelines:repeating:modify': ({ repeating }) => {
                setRepeating((prev) => prev.map((r) => (r.id === repeating.id ? repeating : r)));
                setRepeatingSearchResults((prev) =>
                    prev
                        ? { ...prev, repeating: prev.repeating.map((r) => (r.id === repeating.id ? repeating : r)) }
                        : prev,
                );
                if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, repeating);
            },

            'pipelines:repeating:discontinue': ({ id }) => {
                setRepeating((prev) => prev.filter((r) => r.id !== id));
                setRepeatingSearchResults((prev) =>
                    prev ? { ...prev, repeating: prev.repeating.filter((r) => r.id !== id) } : prev,
                );
                if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, id);
            },
        },
        [],
    );

    const openCreateRepeating = () => {
        setRepeatingDialogMode('edit');
        setRepeatingViewRecord(null);
        setRepeatingDialogCreateData(null);
        repeatingDialogServerErrors.clear();
        setRepeatingDialogOpen(true);
    };

    const openPreviewRepeating = (id: string) => {
        const target = repeating.find((r) => r.id === id);
        if (!target) return;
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
            starts_at: payload.starts_at,
            created_at: new Date().toISOString(),
        };

        setRepeating((prev) => [optimistic, ...prev]);
        markPending(tempId);
        pendingRepeatingTempIdsRef.current.push(tempId);
        setRepeatingDialogOpen(false);
        if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, optimistic);

        enqueue({
            message: 'Repeating chaintask will be created',
            undo: true,
            onCommit: () =>
                RepeatingService.create({
                    project_id: payload.project_id,
                    name: payload.name,
                    frequency: payload.frequency,
                    starts_at: payload.starts_at,
                }).then(
                    (created) => {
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
                        pendingRepeatingTempIdsRef.current = pendingRepeatingTempIdsRef.current.filter(
                            (t) => t !== tempId,
                        );
                        setRepeating((prev) => prev.filter((r) => r.id !== tempId));
                        clearPending(tempId);
                        if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, tempId);
                        repeatingDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create repeating chaintask'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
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
        const target = repeating.find((r) => r.id === id);
        if (!target) return;

        setRepeating((prev) => prev.filter((r) => r.id !== id));
        markPending(id);
        if (ownerIdRef.current) void removeCachedRepeating(ownerIdRef.current, id);

        enqueue({
            message: 'Repeating chaintask will be discontinued',
            undo: true,
            onCommit: () => {
                RepeatingService.discontinue(id).then(
                    () => clearPending(id),
                    (err) => {
                        setRepeating((prev) => [target, ...prev]);
                        clearPending(id);
                        if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, target);
                        enqueue({
                            message: failureMessage(err, 'Failed to discontinue repeating chaintask'),
                            immediate: true,
                        });
                    },
                );
            },
            onUndo: () => {
                setRepeating((prev) => [target, ...prev]);
                clearPending(id);
                if (ownerIdRef.current) void cacheRepeatingItem(ownerIdRef.current, target);
            },
        });
    };

    const forgetRepeatingOfProject = (projectId: string) => {
        setRepeating((prev) => prev.filter((r) => r.project.id !== projectId));
        setRepeatingSearchResults((prev) =>
            prev ? { ...prev, repeating: prev.repeating.filter((r) => r.project.id !== projectId) } : prev,
        );
    };

    const currentRepeating = useMemo(() => {
        const listed = repeatingSearchResults ? mergeById(repeating, repeatingSearchResults.repeating) : repeating;
        const keywords = searchKeywords(repeatingSearchQuery);
        const nameById = new Map(projects.map((project) => [project.id, project.name]));
        const ordered = sortNewestFirst(
            listed.filter(
                (r) =>
                    !projectIdsBeingRemoved.has(r.project.id) &&
                    (repeatingSearchResults === null ||
                        ((!filters.year || new Date(r.starts_at).getUTCFullYear() === filters.year) &&
                            matchesSearch(
                                keywords,
                                r.name,
                                r.blueprint.name,
                                nameById.get(r.project.id) ?? r.project.name,
                            ))),
            ),
        );
        if (repeatingSearchResults !== null && filters.order === 'OLDEST') ordered.reverse();
        return ordered.map((r) => {
            const name = nameById.get(r.project.id);
            return name !== undefined && name !== r.project.name ? { ...r, project: { ...r.project, name } } : r;
        });
    }, [
        repeatingSearchResults,
        repeatingSearchQuery,
        repeating,
        projectIdsBeingRemoved,
        projects,
        filters.order,
        filters.year,
    ]);
    const currentRepeatingHasNext = repeatingSearchResults !== null ? repeatingSearchResults.hasNext : repeatingHasNext;
    const currentLoadMoreRepeating =
        repeatingSearchResults !== null ? handleSearchLoadMoreRepeating : handleLoadMoreRepeating;

    return {
        setRepeatingSearchQuery,
        setRepeatingSearchResults,
        repeatingDialogOpen,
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
