import { enqueueUndoable } from 'providers/ToastProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import dayjs from 'utils/dayjs';
import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import { repeatingPipelineSearchFields } from '@shared/pipeline-search';
import { isTempId } from 'features/pipelines/blueprints/series/BlueprintItem.model';
import { usePipelineSearch } from './usePipelineSearch';
import { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { serverFieldErrorsOf, useDialog } from 'components';
import { mergeById, restoreById, settleTempItems } from 'utils/pagination';
import { useStoredList } from 'hooks/useStoredList';
import { PIPELINE_REPEATING_STORE, updatePipelineRepeating } from 'features/pipelines/repeating/series/Repeating.cache';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { RepeatingDialogPayload, RepeatingViewRecord } from 'features/pipelines/repeating/dialog/Repeating';
import type { RepeatingDialogInstance } from './PipelinesLayout.types';
import { RepeatingService } from 'features/pipelines/repeating/service/RepeatingService';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { SearchFilters } from 'providers/LayoutProvider';
import type { ModuleId } from 'routes/NavigationContext';
import { replaceWithPendingItems, sortNewestFirst } from './PipelinesLayout.model';
import { failureMessage } from 'services/apiClient';

const toRepeatingViewRecord = (target: PipelineRepeatingData): RepeatingViewRecord => ({
    project_id: target.project.id,
    name: target.name,
    frequency: target.frequency,
    starts_at: target.starts_at,
});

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
    const repeatingRecords = useStoredList<PipelineRepeatingData>(ownerId, PIPELINE_REPEATING_STORE);
    const repeating = useMemo(() => sortNewestFirst(repeatingRecords), [repeatingRecords]);
    const updateRepeating = useCallback(
        (update: (repeating: PipelineRepeatingData[]) => PipelineRepeatingData[]) =>
            ownerIdRef.current ? updatePipelineRepeating(ownerIdRef.current, update) : Promise.resolve(),
        [ownerIdRef],
    );
    const [repeatingPagination, setRepeatingPagination] = useState<{
        order: SearchFilters['order'];
        page: number;
        hasNext: boolean;
    } | null>(null);
    const repeatingPage = repeatingPagination?.page ?? 1;
    const repeatingHasNext = repeatingPagination?.order === filters.order && repeatingPagination.hasNext;
    const repeatingFetchedRef = useRef(false);
    const pendingRepeatingTempIdsRef = useRef<string[]>([]);
    const pendingIdsRef = useRef(pendingIds);
    useEffect(() => {
        pendingIdsRef.current = pendingIds;
    }, [pendingIds]);

    const search = usePipelineSearch(
        searchRepeatingPage,
        filters.order,
        ownerId,
        PIPELINE_REPEATING_STORE,
        page === 'PIPELINES' && searchActive,
        repeating,
        enqueue,
        reconciliationTick,
    );
    const repeatingSearchResults = search.result?.items;
    const seedRepeatingSearch = search.seedSource;

    const repeatingDialog = useDialog<RepeatingDialogInstance>();

    const reconnectTick = useSocketReconnectTick();
    const listOrder = useRef(filters.order);
    useEffect(() => {
        listOrder.current = filters.order;
    }, [filters.order]);

    useEffect(() => {
        if (page !== 'PIPELINES') return;
        repeatingFetchedRef.current = true;
        let active = true;

        RepeatingService.list(1, filters.order)
            .then((result) => {
                if (!active || ownerIdRef.current !== ownerId) return;
                seedRepeatingSearch(result.repeating);
                void updateRepeating((prev) => replaceWithPendingItems(prev, result.repeating, pendingIdsRef.current));
                setRepeatingPagination({
                    order: filters.order,
                    page: result.pagination.current_page,
                    hasNext: result.pagination.has_next,
                });
            })
            .catch((error) => {
                if (active) enqueue({ message: failureMessage(error, 'Failed to load repeating chaintasks') });
            });
        return () => {
            active = false;
        };
    }, [
        page,
        enqueue,
        reconnectTick,
        reconciliationTick,
        filters.order,
        ownerId,
        ownerIdRef,
        seedRepeatingSearch,
        updateRepeating,
    ]);

    const handleLoadMoreRepeating = async () => {
        if (!repeatingHasNext) return;
        const result = await RepeatingService.list(repeatingPage + 1, filters.order);
        if (ownerIdRef.current !== ownerId || listOrder.current !== filters.order) return;
        seedRepeatingSearch(result.repeating);
        void updateRepeating((prev) => mergeById(prev, result.repeating));
        setRepeatingPagination({
            order: filters.order,
            page: result.pagination.current_page,
            hasNext: result.pagination.has_next,
        });
    };

    useSocketEvents(
        {
            'pipelines:repeating:create': ({ repeating: created }) => {
                if (!repeatingFetchedRef.current || !mayViewBlueprint(created.blueprint.id)) return;
                const pendingTempIds = pendingRepeatingTempIdsRef.current;
                void updateRepeating((prev) => {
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
                    return prev.map((r) => (r.id === temp.id ? created : r));
                });
            },

            'pipelines:repeating:modify': ({ repeating }) => {
                if (!mayViewBlueprint(repeating.blueprint.id)) return;
                void updateRepeating((prev) => prev.map((r) => (r.id === repeating.id ? repeating : r)));
                search.updateItems((items) => items.map((r) => (r.id === repeating.id ? repeating : r)));
            },

            'pipelines:repeating:discontinue': ({ id }) => {
                void updateRepeating((prev) => prev.filter((r) => r.id !== id));
                search.updateItems((items) => items.filter((r) => r.id !== id));
            },
        },
        [],
    );

    const openCreateRepeating = () => {
        repeatingDialog.open({ repeatingId: null, mode: 'edit', viewRecord: null, initialCreateData: null });
    };

    const openPreviewRepeating = (id: string) => {
        const target = repeating.find((r) => r.id === id) ?? repeatingSearchResults?.find((r) => r.id === id);
        if (!target) return;
        repeatingDialog.open({
            repeatingId: id,
            mode: 'view',
            initialCreateData: null,
            viewRecord: toRepeatingViewRecord(target),
        });
    };

    const repeatingViewRecordOf = ({ repeatingId, viewRecord }: RepeatingDialogInstance) => {
        const target = repeatingId
            ? (repeating.find((r) => r.id === repeatingId) ?? repeatingSearchResults?.find((r) => r.id === repeatingId))
            : undefined;
        return target ? toRepeatingViewRecord(target) : viewRecord;
    };

    const handleSaveRepeating = (payload: RepeatingDialogPayload, close: () => void) => {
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
            void updateRepeating((prev) => [optimistic, ...prev]);
            markPending(tempId);
            pendingRepeatingTempIdsRef.current.push(tempId);
        }
        const removeTemp = () => void updateRepeating((prev) => prev.filter((r) => r.id !== tempId));
        close();

        enqueueUndoable(enqueue, {
            message: 'Repeating chaintask will be created',
            failure: 'Failed to create repeating chaintask',
            pending: [{ employeeId: ownerId, store: PIPELINE_REPEATING_STORE, ids: startsToday ? [tempId] : [] }],
            commit: () =>
                RepeatingService.create(
                    {
                        project_id: payload.project_id,
                        name: payload.name,
                        frequency: payload.frequency,
                        starts_at: payload.starts_at,
                    },
                    [tempId],
                ),
            onSuccess: (created) => {
                if (created === undefined) return;
                if (!created) return removeTemp();
                void updateRepeating((prev) => settleTempItems(prev, [tempId], [created]));
            },
            revert: removeTemp,
            settle: () => {
                finishPreview();
                pendingRepeatingTempIdsRef.current = pendingRepeatingTempIdsRef.current.filter((t) => t !== tempId);
                clearPending(tempId);
            },
            reopen: (error) =>
                repeatingDialog.open({
                    repeatingId: null,
                    mode: 'edit',
                    viewRecord: null,
                    initialCreateData: payload,
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleDiscontinueRepeating = (id: string) => {
        if (isTempId(id) || pendingIds.has(id)) return;
        const listIndex = repeating.findIndex((r) => r.id === id);
        const searchIndex = repeatingSearchResults?.findIndex((r) => r.id === id) ?? -1;
        const target = repeating[listIndex] ?? repeatingSearchResults?.[searchIndex];
        if (!target) return;

        void updateRepeating((prev) => prev.filter((r) => r.id !== id));
        search.updateItems((items) => items.filter((r) => r.id !== id));
        markPending(id);

        enqueueUndoable(enqueue, {
            message: 'Repeating chaintask will be discontinued',
            failure: 'Failed to discontinue repeating chaintask',
            pending: [{ employeeId: ownerId, store: PIPELINE_REPEATING_STORE, ids: [id] }],
            commit: () => RepeatingService.discontinue(id),
            onSuccess: (result) => {
                if (result === null) search.updateItems((items) => items.filter((r) => r.id !== id));
            },
            revert: () => {
                if (listIndex !== -1) void updateRepeating((prev) => restoreById(prev, target, listIndex));
                if (searchIndex !== -1) search.updateItems((items) => restoreById(items, target, searchIndex));
            },
            settle: () => clearPending(id),
        });
    };

    const forgetRepeatingOfProject = (projectId: string) => {
        void updateRepeating((prev) => prev.filter((r) => r.project.id !== projectId));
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
                  pendingIds,
              )
            : repeating;
        const visible = matching.filter((item) => !projectIdsBeingRemoved.has(item.project.id)).map(withProjectName);
        return sortNewestFirst(visible, filters.order);
    }, [
        search.query,
        matchingRepeating,
        repeating,
        projectIdsBeingRemoved,
        projects,
        filters.order,
        getEmployeeById,
        pendingIds,
    ]);

    const submitSearch = search.searchNow;
    const searchRepeating = useCallback((term: string) => submitSearch(term, repeating), [submitSearch, repeating]);

    const currentRepeatingHasNext = search.query ? search.result?.pagination.has_next : repeatingHasNext;
    const currentLoadMoreRepeating = search.query ? search.loadMore : handleLoadMoreRepeating;

    return {
        searchRepeating,
        repeatingDialog,
        repeatingViewRecordOf,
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
