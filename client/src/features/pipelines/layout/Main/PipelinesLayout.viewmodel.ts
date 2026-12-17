import { sortPipelineNames } from '@shared/pipeline-search';
import type { SocketChainlistBlueprint } from 'services/socketClient';
import { searchKeywords, matchesSearchFields } from 'utils/searchKeywords';
import { blueprintSearchFields, projectSearchFields } from '@shared/pipeline-search';
import { usePipelineSearch } from './usePipelineSearch';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import type { ChangeEvent } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import { useIdSet } from 'hooks/useIdSet';
import { useAuthContext, useHasWriteAccess, useModuleMode } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { socket } from 'services/socketClient';
import { useContentDialogServerErrors } from 'components';
import { applyPageResult, mergeById } from 'utils/pagination';
import {
    getCachedBlueprints,
    cacheBlueprint,
    cacheBlueprints,
    removeCachedBlueprint,
    reconcileCachedBlueprints,
} from 'features/pipelines/blueprints/series/Blueprint.cache';
import {
    getCachedProjects,
    cacheProjects,
    cacheProject,
    removeCachedProject,
    reconcileCachedProjects,
} from 'features/pipelines/projects/series/Project.cache';
import type { Employee } from 'providers/EmployeeProvider';
import type {
    PipelineBlueprintData,
    PipelineStep,
    FormFieldConfig,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { isTempId } from 'features/pipelines/blueprints/series/BlueprintItem.model';
import { carryBlueprintExpanded } from 'features/pipelines/blueprints/series/BlueprintItem.viewmodel';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { BlueprintDialogPayload } from 'features/pipelines/blueprints/dialog/Blueprint';
import type { StepDialogPayload, StepViewRecord } from 'features/pipelines/blueprints/dialog/Step';
import type { LinkStepDialogPayload } from 'features/pipelines/blueprints/dialog/LinkStep';
import type { ProjectDialogCreatePayload } from 'features/pipelines/projects/dialog/Project';
import type { ModifyProjectPayload, ModifyProjectSavePayload } from 'features/pipelines/projects/dialog/ModifyProject';
import { DEFAULT_FORM_TEMPLATE } from 'features/pipelines/blueprints/dialog/Form/FormDesignerDialog.model';
import { canLinkToBlueprint } from 'features/pipelines/shared/utility/blueprintReachability';
import {
    buildBlueprintExport,
    getBlueprintExportFamily,
    downloadBlueprintExport,
    parseBlueprintImportFile,
    validateBlueprintImport,
    buildOptimisticSteps,
} from 'features/pipelines/shared/utility/blueprintTransfer';
import type { BlueprintExportFile } from 'features/pipelines/shared/utility/blueprintTransfer';
import { PipelineConflict, PipelineService } from 'features/pipelines/shared/service/PipelineService';
import { readTabId } from 'utils/tabs';
import {
    TABS,
    sortNewestFirst,
    replaceWithPendingItems,
    toBlueprintDialogPayload,
    toLinkStepDialogPayload,
    toModifyProjectPayload,
    toStepDialogPayload,
    withLinkedParents,
    withPendingNewProjects,
    withLiveProjectForms,
} from './PipelinesLayout.model';
import type { StepDialogContext, StepDialogMode, DialogFormType } from './PipelinesLayout.types';
import { usePipelinesRepeating } from './usePipelinesRepeating';
import { ApiEndpoint, failureMessage, operationQueue } from 'services/apiClient';

const searchBlueprintPage = async (...args: Parameters<typeof PipelineService.search>) => {
    const { blueprints, pagination } = await PipelineService.search(...args);
    return { items: blueprints, pagination };
};

const searchProjectPage = async (...args: Parameters<typeof PipelineService.searchProjects>) => {
    const { projects, pagination } = await PipelineService.searchProjects(...args);
    return { items: projects, pagination };
};

function pendingPipelineItemIds(ownerId: string | null, type: 'blueprint' | 'project') {
    const ids = new Set<string>();
    for (const { employeeId, previews } of pipelinePreviewStore.snapshot()) {
        if (employeeId !== ownerId) continue;
        for (const preview of previews) {
            if (type === 'blueprint') {
                if (preview.kind === 'blueprint' || preview.kind === 'newBlueprint') ids.add(preview.id);
                if (preview.kind === 'step') ids.add(preview.blueprintId);
            } else if (preview.kind === 'project' || preview.kind === 'newProject' || preview.kind === 'formSetting') {
                ids.add(preview.id);
            }
        }
    }
    return ids;
}

export function usePipelinesLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('PIPELINES');
    const { query, filters, register, applyRegisteredConfig, setHistorySource, onSearch } = appBar.search;
    const { page } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('PIPELINES');
    const hasWriteAccess = useHasWriteAccess('PIPELINES');
    const { user } = useAuthContext();
    const { employees } = useEmployeeContext();
    const [reconciliationTick, setReconciliationTick] = useState(0);
    useEffect(() => {
        if (!user?.id) return;
        return operationQueue.onReconciliation(
            ({ endpoint, params, status }) => {
                if (status === 204) {
                    if (endpoint === ApiEndpoint.pipeline.removeBlueprint && params?.blueprintId) {
                        void removeCachedBlueprint(user.id, params.blueprintId);
                    }
                    if (endpoint === ApiEndpoint.pipeline.removeProject && params?.id) {
                        void removeCachedProject(user.id, params.id);
                    }
                }
                setReconciliationTick((current) => current + 1);
            },
            ({ endpoint }) => endpoint.startsWith('pipeline.'),
        );
    }, [user?.id]);

    const ownerIdRef = useRef(user?.id ?? null);
    useEffect(() => {
        ownerIdRef.current = user?.id ?? null;
    }, [user?.id]);
    const hasFreshBlueprintsRef = useRef(false);
    const hasFreshProjectsRef = useRef(false);

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() => readTabId(TABS, scoped.get(ScopedKey.tab.pipeline, TABS[0].id)));
    const setTab = (next: string) => {
        const id = readTabId(TABS, next);
        startTransition(() => setTabState(id));
        scoped.set(ScopedKey.tab.pipeline, id);
    };

    const [storedBlueprints, setBlueprints] = useState<PipelineBlueprintData[]>([]);
    const [pendingProjectsByBlueprint, setPendingProjectsByBlueprint] = useState<Record<string, Set<string>>>({});
    const blueprints = useMemo(
        () =>
            withPendingNewProjects(
                hasWriteAccess ? withLinkedParents(storedBlueprints) : storedBlueprints,
                pendingProjectsByBlueprint,
                isTempId,
            ),
        [storedBlueprints, hasWriteAccess, pendingProjectsByBlueprint],
    );
    const blueprintsRef = useRef(blueprints);
    useEffect(() => {
        blueprintsRef.current = blueprints;
    }, [blueprints]);
    const hasWriteAccessRef = useRef(hasWriteAccess);
    useEffect(() => {
        hasWriteAccessRef.current = hasWriteAccess;
    }, [hasWriteAccess]);
    const pendingSteps = useIdSet();
    const pendingForm = useIdSet();
    const [pendingChainTargets, setPendingChainTargets] = useState<Record<string, string[]>>({});
    const { add: addPendingId, remove: removePendingId } = pendingSteps;
    const markPending = useCallback(
        (id: string, linkedBlueprintIds: (string | null | undefined)[] = []) => {
            addPendingId(id);
            const targets = linkedBlueprintIds.filter((target): target is string => !!target);
            if (targets.length > 0) setPendingChainTargets((prev) => ({ ...prev, [id]: targets }));
        },
        [addPendingId],
    );
    const clearPending = useCallback(
        (id: string) => {
            removePendingId(id);
            setPendingChainTargets((prev) => {
                if (!(id in prev)) return prev;
                const next = { ...prev };
                delete next[id];
                return next;
            });
        },
        [removePendingId],
    );
    const pendingIds = useMemo(
        () => new Set([...pendingSteps.ids, ...Object.values(pendingChainTargets).flat()]),
        [pendingSteps.ids, pendingChainTargets],
    );
    const markFormPending = pendingForm.add;
    const clearFormPending = pendingForm.remove;
    const fetchedRef = useRef(false);
    const blueprintOptionsRevision = useRef(0);
    const pendingTempIdsRef = useRef<string[]>([]);
    const importFileInputRef = useRef<HTMLInputElement>(null);

    const blueprintSearch = usePipelineSearch(
        searchBlueprintPage,
        filters.order,
        user?.id ?? null,
        page === 'PIPELINES' && tab === 'BLUEPRINTS',
        blueprints,
        enqueue,
        reconciliationTick,
    );
    const blueprintSearchResults = blueprintSearch.result?.items;
    const seedBlueprintSearch = blueprintSearch.seedSource;
    const [blueprintList, setBlueprintList] = useState<{ page: number; hasNext: boolean; ids: Set<string> }>();
    const [liveBlueprintIds, setLiveBlueprintIds] = useState<ReadonlySet<string>>(() => new Set());
    const blueprintPageRequest = useRef(false);

    const [blueprintDialogOpen, setBlueprintDialogOpen] = useState(false);
    const blueprintDialogServerErrors = useContentDialogServerErrors();
    const projectDialogServerErrors = useContentDialogServerErrors();
    const [modifyingBlueprintId, setModifyingBlueprintId] = useState<string | null>(null);
    const [blueprintDialogData, setBlueprintDialogData] = useState<BlueprintDialogPayload | null>(null);
    const [blueprintDialogForceEnable, setBlueprintDialogForceEnable] = useState(false);

    const [formDialogOpen, setFormDialogOpen] = useState(false);
    const [formDialogForceEnable, setFormDialogForceEnable] = useState(false);
    const [modifyingFormBlueprintId, setModifyingFormBlueprintId] = useState<string | null>(null);
    const [formDialogData, setFormDialogData] = useState<FormFieldConfig[]>([]);
    const [formDialogRequiresDuration, setFormDialogRequiresDuration] = useState(false);
    const [formDialogRequiresSerial, setFormDialogRequiresSerial] = useState(false);
    const formDialogBlueprintIdRef = useRef<string | null>(null);

    const [stepDialogOpen, setStepDialogOpen] = useState(false);
    const [stepDialogMode, setStepDialogMode] = useState<StepDialogMode>('edit');
    const [stepDialogFormType, setStepDialogFormType] = useState<DialogFormType>('create');
    const [stepDialogForceEnable, setStepDialogForceEnable] = useState(false);
    const [stepDialogContext, setStepDialogContext] = useState<StepDialogContext | null>(null);
    const [stepDialogData, setStepDialogData] = useState<StepDialogPayload | null>(null);
    const [stepViewRecord, setStepViewRecord] = useState<StepViewRecord | null>(null);
    const [stepDialogIsFirstStep, setStepDialogIsFirstStep] = useState(false);
    const [stepDialogNumber, setStepDialogNumber] = useState(1);
    const stepDialogServerErrors = useContentDialogServerErrors();

    const [linkStepDialogOpen, setLinkStepDialogOpen] = useState(false);
    const [linkStepDialogMode, setLinkStepDialogMode] = useState<StepDialogMode>('edit');
    const [linkStepDialogFormType, setLinkStepDialogFormType] = useState<DialogFormType>('create');
    const [linkStepDialogForceEnable, setLinkStepDialogForceEnable] = useState(false);
    const [linkStepDialogContext, setLinkStepDialogContext] = useState<StepDialogContext | null>(null);
    const [linkStepDialogData, setLinkStepDialogData] = useState<LinkStepDialogPayload | null>(null);
    const [linkStepViewRecord, setLinkStepViewRecord] = useState<LinkStepDialogPayload | null>(null);
    const [linkStepDialogNumber, setLinkStepDialogNumber] = useState(1);
    const linkStepDialogServerErrors = useContentDialogServerErrors();

    const [storedProjects, setProjects] = useState<PipelineProjectData[]>([]);
    const projects = useMemo(() => withLiveProjectForms(storedProjects, blueprints), [storedProjects, blueprints]);
    const [projectsPage, setProjectsPage] = useState(1);
    const [projectsHasNext, setProjectsHasNext] = useState(false);
    const projectsFetchedRef = useRef(false);
    const pendingProjectTempIdsRef = useRef<string[]>([]);

    const projectSearch = usePipelineSearch(
        searchProjectPage,
        filters.order,
        user?.id ?? null,
        page === 'PIPELINES' && tab === 'PROJECTS',
        projects,
        enqueue,
        reconciliationTick,
    );
    const projectSearchResults = projectSearch.result?.items;
    const seedProjectSearch = projectSearch.seedSource;

    const [projectDialogOpen, setProjectDialogOpen] = useState(false);
    const [modifyingProjectId, setModifyingProjectId] = useState<string | null>(null);
    const [projectDialogCreateData, setProjectDialogCreateData] = useState<ProjectDialogCreatePayload | null>(null);

    const [modifyProjectDialogOpen, setModifyProjectDialogOpen] = useState(false);
    const [modifyProjectDialogData, setModifyProjectDialogData] = useState<ModifyProjectPayload | null>(null);
    const [modifyProjectDialogForceEnable, setModifyProjectDialogForceEnable] = useState(false);
    const modifyProjectDialogServerErrors = useContentDialogServerErrors();

    const projectIdsBeingRemoved = useMemo(
        () =>
            new Set(
                Object.values(pendingProjectsByBlueprint)
                    .flatMap((ids) => [...ids])
                    .filter((id) => !isTempId(id)),
            ),
        [pendingProjectsByBlueprint],
    );

    const pipelinesRepeating = usePipelinesRepeating({
        page,
        filters,
        projects,
        projectIdsBeingRemoved,
        ownerIdRef,
        ownerId: user?.id ?? null,
        searchActive: tab === 'REPEATING',
        reconciliationTick,
        pendingIds,
        mayViewBlueprint: (id: string) =>
            hasWriteAccessRef.current || blueprintsRef.current.some((blueprint) => blueprint.id === id),
        markPending,
        clearPending,
        enqueue,
    });
    const { searchRepeating, openCreateRepeating, forgetRepeatingOfProject } = pipelinesRepeating;

    useEffect(() => {
        if (!ownerIdRef.current) return;
        let cancelled = false;
        getCachedBlueprints(ownerIdRef.current).then((cached) => {
            if (cancelled || hasFreshBlueprintsRef.current || cached.length === 0) return;
            const ordered = sortNewestFirst(cached);
            startTransition(() => setBlueprints(ordered));
        });
        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    useEffect(() => {
        if (!ownerIdRef.current) return;
        let cancelled = false;
        getCachedProjects(ownerIdRef.current).then((cached) => {
            if (cancelled || hasFreshProjectsRef.current || cached.length === 0) return;
            const ordered = sortNewestFirst(cached);
            startTransition(() => setProjects(ordered));
        });
        return () => {
            cancelled = true;
        };
    }, [user?.id]);

    const handleExportBlueprint = async (id: string) => {
        try {
            const family = getBlueprintExportFamily(id, blueprints) ?? (await PipelineService.getBlueprintOptions());
            downloadBlueprintExport(buildBlueprintExport(id, family, employees));
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to export blueprint'), immediate: true });
        }
    };

    const handleFabLongPress = () => {
        if (tab !== 'BLUEPRINTS') return;
        importFileInputRef.current?.click();
    };

    const handleImportFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        let parsed: BlueprintExportFile;
        try {
            parsed = await parseBlueprintImportFile(file);
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to read file'), immediate: true });
            return;
        }

        const errors = validateBlueprintImport(parsed, blueprints, employees);
        if (errors.length > 0) {
            enqueue({ message: errors[0]!, immediate: true });
            return;
        }

        const items = parsed.blueprints;
        const tempIds = items.map((_, index) => `temp_${Date.now()}_${index}`);
        const optimisticBlueprints: PipelineBlueprintData[] = items.map((item, index) => ({
            id: tempIds[index]!,
            name: item.name,
            description: item.description,
            form: item.form,
            steps: buildOptimisticSteps(item, index, tempIds, items, employees),
            has_projects: false,
            parents: [],
            setting_independent_form: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }));

        const finishPreview = pipelinePreviewStore.stage(
            ownerIdRef.current,
            ...optimisticBlueprints.map((blueprint) => ({
                kind: 'newBlueprint' as const,
                id: blueprint.id,
                blueprint,
            })),
        );
        setBlueprints((prev) => [...optimisticBlueprints, ...prev]);
        tempIds.forEach((tempId) => markPending(tempId));
        pendingTempIdsRef.current.push(...tempIds);

        const clearTemps = () => {
            finishPreview();
            pendingTempIdsRef.current = pendingTempIdsRef.current.filter((t) => !tempIds.includes(t));
            tempIds.forEach((tempId) => clearPending(tempId));
            setBlueprints((prev) => prev.filter((b) => !tempIds.includes(b.id)));
        };

        enqueue({
            message: `${items.length > 1 ? 'Blueprints' : 'Blueprint'} will be imported`,
            undo: true,
            onCommit: () =>
                PipelineService.importFamily(items).then(
                    (created) => {
                        created.forEach((blueprint) => socket.emitLocal('pipelines:blueprint:create', { blueprint }));
                        finishPreview();
                        pendingTempIdsRef.current = pendingTempIdsRef.current.filter((t) => !tempIds.includes(t));
                        tempIds.forEach((tempId) => clearPending(tempId));
                        setBlueprints((prev) => {
                            prev.forEach((b) => {
                                const match = tempIds.includes(b.id) && created.find((c) => c.name === b.name);
                                if (match && ownerIdRef.current)
                                    carryBlueprintExpanded(ownerIdRef.current, b.id, match.id);
                            });
                            const withoutTemps = prev.filter((b) => !tempIds.includes(b.id));
                            const existingIds = new Set(withoutTemps.map((b) => b.id));
                            const newOnes = created.filter((b) => !existingIds.has(b.id));
                            return [...newOnes, ...withoutTemps];
                        });
                    },
                    (err) => {
                        clearTemps();
                        if (err instanceof PipelineConflict) return;
                        enqueue({
                            message: failureMessage(err, 'Failed to import blueprints'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: clearTemps,
            restore: () => {
                importFileInputRef.current?.click();
            },
        });
    };

    const activeTabConfig = TABS.find((t) => t.id === tab)!;

    if (page === 'PIPELINES') {
        register({
            searchEnabled: true,
            orderToggle: { list: true, search: true },
            alphabeticalSort: tab !== 'REPEATING',
            hint: activeTabConfig.hint,
        });
    }

    useEffect(() => {
        if (page !== 'PIPELINES') return;
        applyRegisteredConfig();
        setHistorySource(tab);
        return () => setHistorySource(null);
    }, [tab, page, applyRegisteredConfig, setHistorySource]);

    const searchBlueprints = blueprintSearch.searchNow;
    const searchProjects = projectSearch.searchNow;
    onSearch((q) => {
        const term = q.trim();
        if (tab === 'BLUEPRINTS') searchBlueprints(term, blueprints);
        if (tab === 'PROJECTS') searchProjects(term, projects);
        if (tab === 'REPEATING') searchRepeating(term);
    });

    useEffect(() => {
        if (!query.trim()) {
            searchBlueprints('');
            searchProjects('');
            searchRepeating('');
        }
    }, [query, searchBlueprints, searchProjects, searchRepeating]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = false;
        blueprintOptionsRevision.current++;
        projectsFetchedRef.current = false;
    }, [reconnectTick, reconciliationTick]);

    useEffect(() => {
        if (page !== 'PIPELINES' || fetchedRef.current) return;
        fetchedRef.current = true;
        const owner = ownerIdRef.current;
        const revision = blueprintOptionsRevision.current;
        PipelineService.getBlueprintOptions()
            .then((list) => {
                if (revision !== blueprintOptionsRevision.current || ownerIdRef.current !== owner) return;
                hasFreshBlueprintsRef.current = true;
                seedBlueprintSearch(list);
                const ordered = sortNewestFirst(list);
                startTransition(() =>
                    setBlueprints((prev) =>
                        replaceWithPendingItems(prev, ordered, pendingPipelineItemIds(owner, 'blueprint')),
                    ),
                );
                if (ownerIdRef.current) void reconcileCachedBlueprints(ownerIdRef.current, list);
            })
            .catch((error) => {
                if (revision === blueprintOptionsRevision.current)
                    enqueue({ message: failureMessage(error, 'Failed to load blueprints') });
            });
    }, [page, enqueue, reconnectTick, reconciliationTick, seedBlueprintSearch]);

    const loadBlueprintPage = useCallback(
        async (nextPage: number, active: () => boolean) => {
            const owner = ownerIdRef.current;
            const result = await PipelineService.getList(nextPage, filters.order);
            if (!active() || ownerIdRef.current !== owner) return;
            seedBlueprintSearch(result.blueprints);
            const ids = result.blueprints.map(({ id }) => id);
            setBlueprintList((prev) => ({
                page: result.pagination.current_page,
                hasNext: result.pagination.has_next,
                ids: new Set([...(nextPage === 1 ? [] : (prev?.ids ?? [])), ...ids]),
            }));
            setBlueprints((prev) => mergeById(result.blueprints, prev));
            if (owner && !hasFreshBlueprintsRef.current) void cacheBlueprints(owner, result.blueprints);
        },
        [filters.order, seedBlueprintSearch],
    );

    useEffect(() => {
        if (page !== 'PIPELINES' || tab !== 'BLUEPRINTS') return;
        let active = true;
        void loadBlueprintPage(1, () => active).catch((error) => {
            if (active) enqueue({ message: failureMessage(error, 'Failed to load blueprints') });
        });
        return () => {
            active = false;
        };
    }, [page, tab, enqueue, reconnectTick, reconciliationTick, loadBlueprintPage]);

    const currentListIdentity = useRef(filters.order);
    useEffect(() => {
        currentListIdentity.current = filters.order;
    }, [filters.order]);

    const handleLoadMoreBlueprints = async () => {
        if (!blueprintList?.hasNext || blueprintPageRequest.current) return;
        blueprintPageRequest.current = true;
        try {
            await loadBlueprintPage(blueprintList.page + 1, () => currentListIdentity.current === filters.order);
        } finally {
            blueprintPageRequest.current = false;
        }
    };

    useEffect(() => {
        if (page !== 'PIPELINES') return;
        projectsFetchedRef.current = true;
        const owner = ownerIdRef.current;
        let active = true;
        setProjectsHasNext(false);
        PipelineService.getProjects(1, filters.order)
            .then((result) => {
                if (!active || ownerIdRef.current !== owner) return;
                hasFreshProjectsRef.current = true;
                seedProjectSearch(result.projects);
                startTransition(() => {
                    setProjects((prev) =>
                        replaceWithPendingItems(prev, result.projects, pendingPipelineItemIds(owner, 'project')),
                    );
                    setProjectsPage(result.pagination.current_page);
                    setProjectsHasNext(result.pagination.has_next);
                });
                if (owner) {
                    if (result.pagination.has_next) void cacheProjects(owner, result.projects);
                    else void reconcileCachedProjects(owner, result.projects);
                }
            })
            .catch((error) => {
                if (active) enqueue({ message: failureMessage(error, 'Failed to load projects') });
            });
        return () => {
            active = false;
        };
    }, [page, enqueue, reconnectTick, reconciliationTick, filters.order, seedProjectSearch]);

    const handleLoadMoreProjects = async () => {
        if (!projectsHasNext) return;
        const owner = ownerIdRef.current;
        const result = await PipelineService.getProjects(projectsPage + 1, filters.order);
        if (ownerIdRef.current !== owner || currentListIdentity.current !== filters.order) return;
        seedProjectSearch(result.projects);
        applyPageResult(setProjects, setProjectsPage, setProjectsHasNext, result.projects, result.pagination, 'append');
        if (owner) void cacheProjects(owner, result.projects);
    };

    const markProjectPending = (projectId: string, blueprintId: string) => {
        setPendingProjectsByBlueprint((prev) => {
            const next = { ...prev };
            next[blueprintId] = new Set(next[blueprintId]).add(projectId);
            return next;
        });
    };

    const clearProjectPending = (projectId: string, blueprintId: string) => {
        setPendingProjectsByBlueprint((prev) => {
            const set = prev[blueprintId];
            if (!set?.has(projectId)) return prev;
            const nextSet = new Set(set);
            nextSet.delete(projectId);
            const next = { ...prev };
            if (nextSet.size === 0) delete next[blueprintId];
            else next[blueprintId] = nextSet;
            return next;
        });
    };

    const applyBlueprintUpdate = (blueprint: SocketChainlistBlueprint) => {
        const owner = ownerIdRef.current;
        if (!hasWriteAccessRef.current && !blueprint.steps.some((step) => step.doer_ids.includes(owner ?? ''))) {
            setBlueprints((prev) => prev.filter((b) => b.id !== blueprint.id));
            blueprintSearch.updateItems((items) => items.filter((b) => b.id !== blueprint.id));
            if (owner) void removeCachedBlueprint(owner, blueprint.id);
            return;
        }
        const withPendingSteps = (existing: PipelineBlueprintData): PipelineBlueprintData => {
            const pendingSteps = existing.steps.filter((s) => s.id.startsWith('temp_step_'));
            return pendingSteps.length > 0 ? { ...blueprint, steps: [...blueprint.steps, ...pendingSteps] } : blueprint;
        };
        setBlueprints((prev) =>
            prev.map((b) => {
                if (b.id !== blueprint.id) return b;
                const next = withPendingSteps(b);
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                return next;
            }),
        );
        blueprintSearch.updateItems((items) => items.map((b) => (b.id === blueprint.id ? withPendingSteps(b) : b)));
        if (
            !hasWriteAccessRef.current &&
            fetchedRef.current &&
            !blueprintsRef.current.some((b) => b.id === blueprint.id)
        ) {
            setLiveBlueprintIds((prev) => new Set([...prev, blueprint.id]));
            setBlueprints((prev) => (prev.some((b) => b.id === blueprint.id) ? prev : [...prev, blueprint]));
            if (owner) void cacheBlueprint(owner, blueprint);
        }
    };

    useSocketEvents(
        {
            'pipelines:blueprint:create': ({ blueprint }) => {
                if (!fetchedRef.current) return;
                const owner = ownerIdRef.current;
                if (!hasWriteAccessRef.current && !blueprint.steps.some((step) => step.doer_ids.includes(owner ?? '')))
                    return;
                setLiveBlueprintIds((prev) => new Set([...prev, blueprint.id]));
                const pendingTempIds = pendingTempIdsRef.current;
                setBlueprints((prev) => {
                    if (prev.some((b) => b.id === blueprint.id)) return prev;
                    const temp = prev.find((b) => pendingTempIds.includes(b.id) && b.name === blueprint.name);
                    if (!temp) return [blueprint, ...prev];
                    if (ownerIdRef.current) {
                        carryBlueprintExpanded(ownerIdRef.current, temp.id, blueprint.id);
                        void removeCachedBlueprint(ownerIdRef.current, temp.id);
                    }
                    return prev.map((b) => (b.id === temp.id ? blueprint : b));
                });
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, blueprint);
            },

            'pipelines:blueprint:modify': ({ blueprint }) => applyBlueprintUpdate(blueprint),
            'forms:change': (change) => {
                if (change.kind === 'schema') applyBlueprintUpdate(change.blueprint);
            },

            'pipelines:blueprint:remove': ({ id }) => {
                setBlueprints((prev) => prev.filter((b) => b.id !== id));
                blueprintSearch.updateItems((items) => items.filter((b) => b.id !== id));
                if (ownerIdRef.current) void removeCachedBlueprint(ownerIdRef.current, id);
            },

            'pipelines:step:create': ({ blueprint_id, step, replacesId }) => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id || b.steps.some((s) => s.id === step.id)) return b;
                        const temp = b.steps.find(
                            (s) =>
                                s.id === replacesId ||
                                (!replacesId && isTempId(s.id) && s.type === step.type && s.name === step.name),
                        );
                        const next = {
                            ...b,
                            steps: temp ? b.steps.map((s) => (s.id === temp.id ? step : s)) : [...b.steps, step],
                        };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
            },

            'pipelines:step:modify': ({ blueprint_id, step }) => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        const next = { ...b, steps: b.steps.map((s) => (s.id === step.id ? step : s)) };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
            },

            'pipelines:step:remove': ({ blueprint_id, id }) => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        const next = { ...b, steps: b.steps.filter((s) => s.id !== id) };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
            },

            'pipelines:step:swap': ({ blueprint_id, steps }) => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        const merged = b.steps.map((s) => steps.find((u) => u.id === s.id) ?? s);
                        const next = { ...b, steps: merged.sort((a, c) => a.position - c.position) };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
            },

            'pipelines:project:create': ({ project }) => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== project.blueprint.id) return b;
                        const next = { ...b, has_projects: true };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
                blueprintSearch.updateItems((items) =>
                    items.map((b) => (b.id === project.blueprint.id ? { ...b, has_projects: true } : b)),
                );
                if (!projectsFetchedRef.current) return;
                if (!hasWriteAccessRef.current && !project.doer_ids.includes(ownerIdRef.current ?? '')) return;
                const pendingTempIds = pendingProjectTempIdsRef.current;
                setProjects((prev) => {
                    if (prev.some((p) => p.id === project.id)) return prev;
                    const temp = prev.find(
                        (p) =>
                            pendingTempIds.includes(p.id) &&
                            p.name === project.name &&
                            p.blueprint.id === project.blueprint.id,
                    );
                    if (!temp) return [project, ...prev];
                    if (ownerIdRef.current) void removeCachedProject(ownerIdRef.current, temp.id);
                    return prev.map((p) => (p.id === temp.id ? project : p));
                });
                if (ownerIdRef.current) void cacheProject(ownerIdRef.current, project);
            },

            'pipelines:project:modify': ({ project }) => {
                setProjects((prev) => mergeById(prev, [project]));
                projectSearch.updateItems((items) => mergeById(items, [project]));
                if (ownerIdRef.current) void cacheProject(ownerIdRef.current, project);
            },

            'pipelines:project:remove': ({ id, blueprint_id, has_projects }) => {
                setProjects((prev) => prev.filter((p) => p.id !== id));
                projectSearch.updateItems((items) => items.filter((p) => p.id !== id));
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        const next = { ...b, has_projects };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
                blueprintSearch.updateItems((items) =>
                    items.map((b) => (b.id === blueprint_id ? { ...b, has_projects } : b)),
                );
                if (ownerIdRef.current) void removeCachedProject(ownerIdRef.current, id);
            },
        },
        [],
    );

    const openCreateBlueprint = () => {
        setModifyingBlueprintId(null);
        setBlueprintDialogData(null);
        setBlueprintDialogForceEnable(false);
        setBlueprintDialogOpen(true);
        blueprintDialogServerErrors.clear();
    };

    const openModifyBlueprint = (id: string) => {
        const target = blueprints.find((b) => b.id === id);
        if (!target) return;
        setModifyingBlueprintId(id);
        setBlueprintDialogData(toBlueprintDialogPayload(target));
        setBlueprintDialogForceEnable(false);
        setBlueprintDialogOpen(true);
        blueprintDialogServerErrors.clear();
    };

    const openModifyForm = (id: string) => {
        const target = blueprints.find((b) => b.id === id);
        if (!target) return;
        formDialogBlueprintIdRef.current = id;
        setModifyingFormBlueprintId(id);
        setFormDialogData(target.form);
        setFormDialogForceEnable(false);
        setFormDialogRequiresDuration(target.steps.some((s) => s.type === 'STEP' && s.setting_additional_duration));
        setFormDialogRequiresSerial(target.parents.length > 0 && target.setting_independent_form);
        setFormDialogOpen(true);
    };

    useEffect(() => {
        if (!formDialogOpen || !modifyingFormBlueprintId) {
            formDialogBlueprintIdRef.current = null;
            return;
        }
        if (formDialogBlueprintIdRef.current !== modifyingFormBlueprintId) {
            formDialogBlueprintIdRef.current = modifyingFormBlueprintId;
            return;
        }
        const target = blueprints.find((b) => b.id === modifyingFormBlueprintId);
        if (!target) return;
        if (!formDialogForceEnable) setFormDialogData(target.form);
        setFormDialogRequiresDuration(target.steps.some((s) => s.type === 'STEP' && s.setting_additional_duration));
        setFormDialogRequiresSerial(target.parents.length > 0 && target.setting_independent_form);
    }, [blueprints, modifyingFormBlueprintId, formDialogOpen, formDialogForceEnable]);

    const formDialogReservedLabels = useMemo(() => {
        if (!modifyingFormBlueprintId) return [];
        const labels = new Set<string>();
        for (const b of blueprints) {
            for (const s of b.steps) {
                if (s.type !== 'LINK' || s.link_blueprint?.id !== modifyingFormBlueprintId) continue;
                for (const f of s.formula_data ?? []) labels.add(f.label);
            }
        }
        return [...labels];
    }, [blueprints, modifyingFormBlueprintId]);

    const openCreateProject = () => {
        setModifyingProjectId(null);
        setProjectDialogCreateData(null);
        setProjectDialogOpen(true);
        projectDialogServerErrors.clear();
    };

    const openModifyProject = (id: string) => {
        const target = projects.find((p) => p.id === id) ?? projectSearchResults?.find((p) => p.id === id);
        if (!target) return;
        setModifyingProjectId(id);
        setModifyProjectDialogData(toModifyProjectPayload(target, employees));
        setModifyProjectDialogForceEnable(false);
        modifyProjectDialogServerErrors.clear();
        setModifyProjectDialogOpen(true);
    };

    const handleFabClick = () => {
        if (tab === 'BLUEPRINTS') openCreateBlueprint();
        else if (tab === 'PROJECTS') openCreateProject();
        else openCreateRepeating();
    };

    const handleSaveBlueprint = (payload: BlueprintDialogPayload) => {
        if (modifyingBlueprintId) {
            const id = modifyingBlueprintId;
            const previous = blueprints.find((b) => b.id === id);
            if (!previous) return;

            const merged = { ...previous, ...payload, updated_at: new Date().toISOString() };
            setBlueprints((prev) => prev.map((b) => (b.id === id ? merged : b)));
            const finishPreview = pipelinePreviewStore.stage(user?.id, { kind: 'blueprint', id, patch: payload });
            setBlueprintDialogOpen(false);
            setModifyingBlueprintId(null);
            setBlueprintDialogData(null);
            markPending(id);

            enqueue({
                message: 'Blueprint will be updated',
                undo: true,
                onCommit: () => {
                    return PipelineService.update(id, payload).then(
                        (blueprint) => {
                            socket.emitLocal('pipelines:blueprint:modify', { blueprint });
                            finishPreview();
                            clearPending(id);
                        },
                        (err) => {
                            if (err instanceof PipelineConflict) {
                                finishPreview();
                                clearPending(id);
                                return;
                            }
                            setBlueprints((prev) => prev.map((b) => (b.id === id ? previous : b)));
                            finishPreview();
                            clearPending(id);
                            blueprintDialogServerErrors.captureFailure(err);
                            enqueue({
                                message: failureMessage(err, 'Failed to update blueprint'),
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => {
                    setBlueprints((prev) => prev.map((b) => (b.id === id ? previous : b)));
                    finishPreview();
                    clearPending(id);
                },
                restore: () => {
                    setModifyingBlueprintId(id);
                    setBlueprintDialogData(payload);
                    setBlueprintDialogForceEnable(true);
                    setBlueprintDialogOpen(true);
                    blueprintDialogServerErrors.restore();
                },
            });
            return;
        }

        const tempId = `temp_${Date.now()}`;
        const optimistic: PipelineBlueprintData = {
            id: tempId,
            name: payload.name,
            description: payload.description,
            form: DEFAULT_FORM_TEMPLATE,
            steps: [],
            has_projects: false,
            parents: [],
            setting_independent_form: true,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        const finishPreview = pipelinePreviewStore.stage(user?.id, {
            kind: 'newBlueprint',
            id: optimistic.id,
            blueprint: optimistic,
        });
        setBlueprints((prev) => [optimistic, ...prev]);
        markPending(tempId);
        pendingTempIdsRef.current.push(tempId);
        setBlueprintDialogOpen(false);
        setBlueprintDialogData(null);
        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, optimistic);

        enqueue({
            message: 'Blueprint will be created',
            undo: true,
            onCommit: () =>
                PipelineService.create({ ...payload, form: DEFAULT_FORM_TEMPLATE }).then(
                    (blueprint) => {
                        pendingTempIdsRef.current = pendingTempIdsRef.current.filter((t) => t !== tempId);
                        if (ownerIdRef.current) carryBlueprintExpanded(ownerIdRef.current, tempId, blueprint.id);
                        setBlueprints((prev) =>
                            prev.some((b) => b.id === blueprint.id)
                                ? prev.filter((b) => b.id !== tempId)
                                : prev.some((b) => b.id === tempId)
                                  ? prev.map((b) => (b.id === tempId ? blueprint : b))
                                  : [blueprint, ...prev],
                        );
                        socket.emitLocal('pipelines:blueprint:create', { blueprint });
                        finishPreview();
                        clearPending(tempId);
                        if (ownerIdRef.current) {
                            void removeCachedBlueprint(ownerIdRef.current, tempId);
                            void cacheBlueprint(ownerIdRef.current, blueprint);
                        }
                    },
                    (err) => {
                        finishPreview();
                        pendingTempIdsRef.current = pendingTempIdsRef.current.filter((t) => t !== tempId);
                        setBlueprints((prev) => prev.filter((b) => b.id !== tempId));
                        clearPending(tempId);
                        if (ownerIdRef.current) void removeCachedBlueprint(ownerIdRef.current, tempId);
                        if (err instanceof PipelineConflict) return;
                        blueprintDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create blueprint'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
                finishPreview();
                pendingTempIdsRef.current = pendingTempIdsRef.current.filter((t) => t !== tempId);
                setBlueprints((prev) => prev.filter((b) => b.id !== tempId));
                clearPending(tempId);
                if (ownerIdRef.current) void removeCachedBlueprint(ownerIdRef.current, tempId);
            },
            restore: () => {
                setBlueprintDialogData(payload);
                setBlueprintDialogForceEnable(true);
                setBlueprintDialogOpen(true);
                blueprintDialogServerErrors.restore();
            },
        });
    };

    const handleRemoveBlueprint = (id: string) => {
        const target = blueprints.find((b) => b.id === id);
        if (!target) return;

        setBlueprints((prev) => prev.filter((b) => b.id !== id));
        const searched = blueprintSearchResults?.some((b) => b.id === id);
        blueprintSearch.updateItems((items) => items.filter((b) => b.id !== id));
        const restoreBlueprint = () => {
            setBlueprints((prev) => mergeById(prev, [target]));
            if (searched) blueprintSearch.updateItems((items) => mergeById(items, [target]));
        };
        const finishPreview = pipelinePreviewStore.stage(user?.id, { kind: 'blueprint', id, patch: null });
        markPending(
            id,
            target.steps.map((s) => s.link_blueprint?.id),
        );

        enqueue({
            message: 'Blueprint will be removed',
            undo: true,
            onCommit: () => {
                return PipelineService.remove(id).then(
                    () => {
                        socket.emitLocal('pipelines:blueprint:remove', { id });
                        finishPreview();
                        clearPending(id);
                    },
                    (err) => {
                        if (err instanceof PipelineConflict) {
                            finishPreview();
                            clearPending(id);
                            return;
                        }
                        restoreBlueprint();
                        finishPreview();
                        clearPending(id);
                        enqueue({
                            message: failureMessage(err, 'Failed to remove blueprint'),
                            immediate: true,
                        });
                    },
                );
            },
            onUndo: () => {
                restoreBlueprint();
                finishPreview();
                clearPending(id);
            },
        });
    };

    const handleSaveForm = (form: FormFieldConfig[]) => {
        const id = modifyingFormBlueprintId;
        const previous = blueprints.find((b) => b.id === id);
        if (!id || !previous) return;

        const merged = { ...previous, form, updated_at: new Date().toISOString() };
        setBlueprints((prev) => prev.map((b) => (b.id === id ? merged : b)));
        const finishPreview = pipelinePreviewStore.stage(user?.id, { kind: 'blueprint', id, patch: { form } });
        setFormDialogOpen(false);
        setModifyingFormBlueprintId(null);
        markFormPending(id);

        enqueue({
            message: 'Form will be updated',
            undo: true,
            onCommit: () =>
                PipelineService.updateForm(id, form).then(
                    (blueprint) => {
                        socket.emitLocal('forms:change', { kind: 'schema', blueprint });
                        finishPreview();
                        clearFormPending(id);
                    },
                    (err) => {
                        if (err instanceof PipelineConflict) {
                            finishPreview();
                            clearFormPending(id);
                            return;
                        }
                        setBlueprints((prev) => prev.map((b) => (b.id === id ? previous : b)));
                        finishPreview();
                        clearFormPending(id);
                        enqueue({
                            message: failureMessage(err, 'Failed to update form'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
                setBlueprints((prev) => prev.map((b) => (b.id === id ? previous : b)));
                finishPreview();
                clearFormPending(id);
            },
            restore: () => {
                setModifyingFormBlueprintId(id);
                setFormDialogData(form);
                setFormDialogForceEnable(true);
                setFormDialogOpen(true);
            },
        });
    };

    const handleModifyProject = (payload: ModifyProjectSavePayload) => {
        if (!modifyingProjectId) return;
        const id = modifyingProjectId;
        const previous = projects.find((p) => p.id === id) ?? projectSearchResults?.find((p) => p.id === id);
        if (!previous) return;

        const merged = {
            ...previous,
            name: payload.name,
            doer_mode: payload.doer_mode,
            doer_list: payload.doer_ids,
            updated_at: new Date().toISOString(),
        };
        const updateProject = (project: PipelineProjectData) => {
            setProjects((prev) => prev.map((p) => (p.id === id ? project : p)));
            projectSearch.updateItems((items) => items.map((p) => (p.id === id ? project : p)));
        };
        updateProject(merged);
        const finishPreview = pipelinePreviewStore.stage(user?.id, {
            kind: 'project',
            id,
            patch: { name: merged.name, doer_mode: merged.doer_mode, doer_list: merged.doer_list },
            source: { ...previous, form_settings: {} },
        });
        setModifyProjectDialogOpen(false);
        setModifyingProjectId(null);
        setModifyProjectDialogData(null);
        markPending(id);

        enqueue({
            message: 'Project will be updated',
            undo: true,
            onCommit: () => {
                return PipelineService.updateProject(id, {
                    name: payload.name,
                    doer_mode: payload.doer_mode,
                    doer_ids: payload.doer_ids,
                }).then(
                    (project) => {
                        socket.emitLocal('pipelines:project:modify', { project });
                        finishPreview();
                        clearPending(id);
                    },
                    (err) => {
                        if (err instanceof PipelineConflict) {
                            finishPreview();
                            clearPending(id);
                            return;
                        }
                        updateProject(previous);
                        finishPreview();
                        clearPending(id);
                        modifyProjectDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to update project'),
                            immediate: true,
                        });
                        throw err;
                    },
                );
            },
            onUndo: () => {
                updateProject(previous);
                finishPreview();
                clearPending(id);
            },
            restore: () => {
                const doers = payload.doer_ids
                    .map((doerId) => employees.find((e) => e.id === doerId))
                    .filter((e): e is Employee => !!e);
                setModifyingProjectId(id);
                setModifyProjectDialogData({
                    name: payload.name,
                    doers,
                    doer_mode: payload.doer_mode,
                    doer_ids: payload.doer_ids,
                    project_id: id,
                });
                setModifyProjectDialogForceEnable(true);
                setModifyProjectDialogOpen(true);
                modifyProjectDialogServerErrors.restore();
            },
        });
    };

    const handleSaveProject = (payload: ProjectDialogCreatePayload) => {
        const blueprint = blueprints.find((b) => b.id === payload.blueprint_id);
        if (!blueprint) return;

        const now = Date.now();
        const tempIds = payload.rows.map((_, i) => `temp_project_${now}_${i}`);
        const optimistic: PipelineProjectData[] = payload.rows.map((row, i) => ({
            id: tempIds[i],
            name: row.name,
            blueprint: { id: blueprint.id, name: blueprint.name },
            start_number: row.start_number,
            doer_ids: [],
            doer_mode: 'EVERYONE',
            doer_list: [],
            setting_internal_form_enabled: false,
            setting_external_form_enabled: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        }));

        const finishPreview = pipelinePreviewStore.stage(
            user?.id,
            ...optimistic.map((project) => ({
                kind: 'newProject' as const,
                id: project.id,
                project: { ...project, form_settings: {} },
            })),
        );
        setProjects((prev) => [...optimistic, ...prev]);
        tempIds.forEach((tempId) => {
            markPending(tempId);
            markProjectPending(tempId, blueprint.id);
            pendingProjectTempIdsRef.current.push(tempId);
        });
        setProjectDialogOpen(false);
        if (ownerIdRef.current) void cacheProjects(ownerIdRef.current, optimistic);

        enqueue({
            message: `${optimistic.length === 1 ? 'Project' : 'Projects'} will be created`,
            undo: true,
            onCommit: () => {
                return PipelineService.createProjects(
                    payload.rows.map((row) => ({
                        blueprint_id: payload.blueprint_id,
                        name: row.name,
                        start_number: row.start_number,
                    })),
                ).then(
                    (createdProjects) => {
                        createdProjects.forEach((project) => socket.emitLocal('pipelines:project:create', { project }));
                        finishPreview();
                        tempIds.forEach((tempId) => {
                            pendingProjectTempIdsRef.current = pendingProjectTempIdsRef.current.filter(
                                (t) => t !== tempId,
                            );
                        });
                        setProjects((prev) =>
                            createdProjects.reduce(
                                (next, project, i) =>
                                    next.some((p) => p.id === project.id)
                                        ? next.filter((p) => p.id !== tempIds[i])
                                        : next.some((p) => p.id === tempIds[i])
                                          ? next.map((p) => (p.id === tempIds[i] ? project : p))
                                          : [project, ...next],
                                prev,
                            ),
                        );
                        tempIds.forEach((tempId) => {
                            clearPending(tempId);
                            clearProjectPending(tempId, blueprint.id);
                        });
                        if (ownerIdRef.current) {
                            tempIds.forEach((tempId) => void removeCachedProject(ownerIdRef.current!, tempId));
                            void cacheProjects(ownerIdRef.current, createdProjects);
                        }
                    },
                    (err) => {
                        finishPreview();
                        tempIds.forEach((tempId) => {
                            pendingProjectTempIdsRef.current = pendingProjectTempIdsRef.current.filter(
                                (t) => t !== tempId,
                            );
                        });
                        setProjects((prev) => prev.filter((p) => !tempIds.includes(p.id)));
                        tempIds.forEach((tempId) => {
                            clearPending(tempId);
                            clearProjectPending(tempId, blueprint.id);
                        });
                        if (ownerIdRef.current)
                            tempIds.forEach((tempId) => void removeCachedProject(ownerIdRef.current!, tempId));
                        if (err instanceof PipelineConflict) return;
                        projectDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to create project'),
                            immediate: true,
                        });
                        throw err;
                    },
                );
            },
            onUndo: () => {
                finishPreview();
                tempIds.forEach((tempId) => {
                    pendingProjectTempIdsRef.current = pendingProjectTempIdsRef.current.filter((t) => t !== tempId);
                });
                setProjects((prev) => prev.filter((p) => !tempIds.includes(p.id)));
                tempIds.forEach((tempId) => {
                    clearPending(tempId);
                    clearProjectPending(tempId, blueprint.id);
                });
                if (ownerIdRef.current)
                    tempIds.forEach((tempId) => void removeCachedProject(ownerIdRef.current!, tempId));
            },
            restore: () => {
                setProjectDialogCreateData({ blueprint_id: payload.blueprint_id, rows: payload.rows });
                setProjectDialogOpen(true);
                projectDialogServerErrors.restore();
            },
        });
    };

    const handleRemoveProject = (id: string) => {
        const listed = projects.find((p) => p.id === id);
        const searched = projectSearchResults?.find((p) => p.id === id);
        const target = listed ?? searched;
        if (!target) return;
        const blueprintId = target.blueprint.id;
        const wasLastProject = !projects.some((p) => p.id !== id && p.blueprint.id === blueprintId);

        setProjects((prev) => prev.filter((p) => p.id !== id));
        projectSearch.updateItems((items) => items.filter((p) => p.id !== id));
        if (wasLastProject)
            setBlueprints((prev) => prev.map((b) => (b.id === blueprintId ? { ...b, has_projects: false } : b)));
        const finishPreview = pipelinePreviewStore.stage(user?.id, { kind: 'project', id, patch: null });
        markPending(id);
        markProjectPending(id, blueprintId);

        const restore = () => {
            if (listed) setProjects((prev) => mergeById(prev, [target]));
            if (searched) projectSearch.updateItems((items) => mergeById(items, [target]));
            if (wasLastProject)
                setBlueprints((prev) => prev.map((b) => (b.id === blueprintId ? { ...b, has_projects: true } : b)));
            finishPreview();
        };

        enqueue({
            message: 'Project will be removed',
            undo: true,
            onCommit: () => {
                return PipelineService.removeProject(id).then(
                    () => {
                        finishPreview();
                        forgetRepeatingOfProject(id);
                        clearPending(id);
                        clearProjectPending(id, blueprintId);
                    },
                    (err) => {
                        if (err instanceof PipelineConflict) {
                            finishPreview();
                            clearPending(id);
                            clearProjectPending(id, blueprintId);
                            return;
                        }
                        restore();
                        clearPending(id);
                        clearProjectPending(id, blueprintId);
                        enqueue({
                            message: failureMessage(err, 'Failed to remove project'),
                            immediate: true,
                        });
                    },
                );
            },
            onUndo: () => {
                restore();
                clearPending(id);
                clearProjectPending(id, blueprintId);
            },
        });
    };

    const openAddStep = useCallback(
        (blueprintId: string) => {
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            setStepDialogMode('edit');
            setStepDialogFormType('create');
            setStepDialogForceEnable(false);
            setStepDialogContext({ blueprintId, stepId: null });
            setStepDialogData(null);
            setStepDialogIsFirstStep((blueprint?.steps.length ?? 0) === 0);
            setStepDialogNumber((blueprint?.steps.length ?? 0) + 1);
            stepDialogServerErrors.clear();
            setStepDialogOpen(true);
        },
        [blueprints, stepDialogServerErrors],
    );

    const openAddLinkStep = useCallback(
        (blueprintId: string) => {
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            setLinkStepDialogMode('edit');
            setLinkStepDialogFormType('create');
            setLinkStepDialogForceEnable(false);
            setLinkStepDialogContext({ blueprintId, stepId: null });
            setLinkStepDialogData(null);
            setLinkStepDialogNumber((blueprint?.steps.length ?? 0) + 1);
            linkStepDialogServerErrors.clear();
            setLinkStepDialogOpen(true);
        },
        [blueprints, linkStepDialogServerErrors],
    );

    const openModifyLinkStep = (blueprintId: string, step: PipelineStep) => {
        setLinkStepDialogMode('edit');
        setLinkStepDialogFormType('modify');
        setLinkStepDialogForceEnable(false);
        setLinkStepDialogContext({ blueprintId, stepId: step.id });
        setLinkStepDialogData(toLinkStepDialogPayload(step));
        setLinkStepDialogNumber(step.position + 1);
        linkStepDialogServerErrors.clear();
        setLinkStepDialogOpen(true);
    };

    const openPreviewLinkStep = (blueprintId: string, step: PipelineStep) => {
        setLinkStepDialogMode('view');
        setLinkStepDialogFormType('modify');
        setLinkStepDialogContext({ blueprintId, stepId: step.id });
        setLinkStepViewRecord(toLinkStepDialogPayload(step));
        setLinkStepDialogNumber(step.position + 1);
        setLinkStepDialogOpen(true);
    };

    const openModifyStep = (blueprintId: string, step: PipelineStep) => {
        if (step.type === 'LINK') {
            openModifyLinkStep(blueprintId, step);
            return;
        }
        setStepDialogMode('edit');
        setStepDialogFormType('modify');
        setStepDialogForceEnable(false);
        setStepDialogContext({ blueprintId, stepId: step.id });
        setStepDialogData(toStepDialogPayload(step, employees));
        setStepDialogIsFirstStep(step.position === 0);
        setStepDialogNumber(step.position + 1);
        stepDialogServerErrors.clear();
        setStepDialogOpen(true);
    };

    const openPreviewStep = (blueprintId: string, step: PipelineStep) => {
        if (step.type === 'LINK') return openPreviewLinkStep(blueprintId, step);
        const siblingSteps = blueprints.find((b) => b.id === blueprintId)?.steps ?? [];
        const stepNameById = (id: string | null): string | null =>
            id ? (siblingSteps.find((s) => s.id === id)?.name ?? null) : null;
        setStepDialogMode('view');
        setStepDialogFormType('modify');
        setStepDialogContext({ blueprintId, stepId: step.id });
        setStepDialogNumber(step.position + 1);
        setStepViewRecord({
            doerNames: (step.doer_ids ?? [])
                .map((id) => employees.find((e) => e.id === id)?.name)
                .filter((name): name is string => !!name),
            name: step.name,
            color: step.color,
            duration: step.duration,
            setting_async_mode: step.setting_async_mode,
            setting_inherit_time: step.setting_inherit_time,
            setting_examine_timetable: step.setting_examine_timetable,
            setting_notify_doers: step.setting_notify_doers,
            setting_choose_doer: step.setting_choose_doer,
            setting_remarks: step.setting_remarks,
            setting_form_submit: step.setting_form_submit,
            form_links: step.form_links,
            setting_file_upload: step.setting_file_upload,
            setting_record_location: step.setting_record_location,
            setting_additional_duration: step.setting_additional_duration,
            setting_utility_mode: step.setting_utility_mode,
            setting_yes_action: step.setting_yes_action,
            yesStepName: stepNameById(step.setting_yes_jump_step_id),
            setting_no_action: step.setting_no_action,
            noStepName: stepNameById(step.setting_no_jump_step_id),
            setting_skip_action: step.setting_skip_action,
            skipStepName: stepNameById(step.setting_skip_jump_step_id),
        });
        setStepDialogIsFirstStep(step.position === 0);
        setStepDialogOpen(true);
    };

    const settleTempStep = (blueprintId: string, tempId: string, step: PipelineStep) =>
        setBlueprints((prev) =>
            prev.map((b) => {
                if (b.id !== blueprintId) return b;
                const steps = b.steps.some((s) => s.id === step.id)
                    ? b.steps.filter((s) => s.id !== tempId)
                    : b.steps.some((s) => s.id === tempId)
                      ? b.steps.map((s) => (s.id === tempId ? step : s))
                      : [...b.steps, step];
                const next = { ...b, steps };
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                return next;
            }),
        );

    const handleSaveStep = (payload: StepDialogPayload) => {
        if (!stepDialogContext) return;
        const { blueprintId, stepId } = stepDialogContext;

        const body = {
            type: 'STEP' as const,
            doer_ids: payload.doers.map((d) => d.id),
            name: payload.name,
            color: payload.color,
            duration: payload.duration,
            setting_async_mode: payload.setting_async_mode,
            setting_inherit_time: payload.setting_inherit_time,
            setting_examine_timetable: payload.setting_examine_timetable,
            setting_notify_doers: payload.setting_notify_doers,
            setting_choose_doer: payload.setting_choose_doer,
            setting_remarks: payload.setting_remarks,
            setting_form_submit: payload.setting_form_submit,
            form_links: payload.form_links,
            setting_file_upload: payload.setting_file_upload,
            setting_record_location: payload.setting_record_location,
            setting_additional_duration: payload.setting_additional_duration,
            setting_utility_mode: payload.setting_utility_mode,
            setting_yes_action: payload.setting_yes_action,
            setting_yes_jump_step_id: payload.setting_yes_jump_step_id,
            setting_no_action: payload.setting_no_action,
            setting_no_jump_step_id: payload.setting_no_jump_step_id,
            setting_skip_action: payload.setting_skip_action,
            setting_skip_jump_step_id: payload.setting_skip_jump_step_id,
        };

        if (stepId) {
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            const previous = blueprint?.steps.find((s) => s.id === stepId);
            if (!blueprint || !previous) return;

            const optimistic: PipelineStep = {
                ...previous,
                name: payload.name,
                color: payload.color,
                duration: payload.duration,
                setting_async_mode: payload.setting_async_mode,
                setting_inherit_time: payload.setting_inherit_time,
                setting_examine_timetable: payload.setting_examine_timetable,
                setting_notify_doers: payload.setting_notify_doers,
                setting_choose_doer: payload.setting_choose_doer,
                setting_remarks: payload.setting_remarks,
                setting_form_submit: payload.setting_form_submit,
                form_links: payload.form_links,
                setting_file_upload: payload.setting_file_upload,
                setting_record_location: payload.setting_record_location,
                setting_additional_duration: payload.setting_additional_duration,
                setting_utility_mode: payload.setting_utility_mode,
                setting_yes_action: payload.setting_yes_action,
                setting_yes_jump_step_id: payload.setting_yes_jump_step_id,
                setting_no_action: payload.setting_no_action,
                setting_no_jump_step_id: payload.setting_no_jump_step_id,
                setting_skip_action: payload.setting_skip_action,
                setting_skip_jump_step_id: payload.setting_skip_jump_step_id,
                doer_ids: payload.doers.map((d) => d.id),
            };

            setBlueprints((prev) =>
                prev.map((b) =>
                    b.id !== blueprintId
                        ? b
                        : {
                              ...b,
                              steps: b.steps.map((s) => (s.id === stepId ? optimistic : s)),
                          },
                ),
            );
            const finishPreview = pipelinePreviewStore.stage(user?.id, {
                kind: 'step',
                blueprintId,
                id: stepId,
                step: optimistic,
            });
            setStepDialogOpen(false);
            setStepDialogContext(null);
            setStepDialogData(null);
            markPending(stepId);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () => {
                    return PipelineService.modifyStep(blueprintId, stepId, body).then(
                        (step) => {
                            setBlueprints((prev) =>
                                prev.map((b) =>
                                    b.id !== blueprintId
                                        ? b
                                        : {
                                              ...b,
                                              steps: b.steps.map((s) => (s.id === step.id ? step : s)),
                                          },
                                ),
                            );
                            socket.emitLocal('pipelines:step:modify', {
                                blueprint_id: blueprintId,
                                step,
                            });
                            finishPreview();
                            clearPending(stepId);
                        },
                        (err) => {
                            if (err instanceof PipelineConflict) {
                                finishPreview();
                                clearPending(stepId);
                                return;
                            }
                            setBlueprints((prev) =>
                                prev.map((b) =>
                                    b.id !== blueprintId
                                        ? b
                                        : {
                                              ...b,
                                              steps: b.steps.map((s) => (s.id === stepId ? previous : s)),
                                          },
                                ),
                            );
                            finishPreview();
                            clearPending(stepId);
                            stepDialogServerErrors.captureFailure(err);
                            enqueue({
                                message: failureMessage(err, 'Failed to update step'),
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => {
                    setBlueprints((prev) =>
                        prev.map((b) =>
                            b.id !== blueprintId
                                ? b
                                : {
                                      ...b,
                                      steps: b.steps.map((s) => (s.id === stepId ? previous : s)),
                                  },
                        ),
                    );
                    finishPreview();
                    clearPending(stepId);
                },
                restore: () => {
                    setStepDialogForceEnable(true);
                    setStepDialogContext({ blueprintId, stepId });
                    setStepDialogData(payload);
                    setStepDialogOpen(true);
                    stepDialogServerErrors.restore();
                },
            });
            return;
        }

        const tempId = `temp_step_${Date.now()}`;
        const optimistic: PipelineStep = {
            id: tempId,
            position:
                Math.max(
                    -1,
                    ...(blueprints.find((b) => b.id === blueprintId)?.steps.map((step) => step.position) ?? []),
                ) + 1,
            name: payload.name,
            color: payload.color,
            type: 'STEP',
            duration: payload.duration,
            setting_async_mode: payload.setting_async_mode,
            setting_inherit_time: payload.setting_inherit_time,
            setting_examine_timetable: payload.setting_examine_timetable,
            setting_notify_doers: payload.setting_notify_doers,
            setting_choose_doer: payload.setting_choose_doer,
            setting_remarks: payload.setting_remarks,
            setting_form_submit: payload.setting_form_submit,
            form_links: payload.form_links,
            setting_file_upload: payload.setting_file_upload,
            setting_record_location: payload.setting_record_location,
            setting_additional_duration: payload.setting_additional_duration,
            setting_utility_mode: payload.setting_utility_mode,
            setting_independent_form: false,
            setting_forward_uploads: false,
            setting_computed_columns: false,
            formula_data: [],
            setting_yes_action: payload.setting_yes_action,
            setting_yes_jump_step_id: payload.setting_yes_jump_step_id,
            setting_no_action: payload.setting_no_action,
            setting_no_jump_step_id: payload.setting_no_jump_step_id,
            setting_skip_action: payload.setting_skip_action,
            setting_skip_jump_step_id: payload.setting_skip_jump_step_id,
            link_blueprint: null,
            doer_ids: payload.doers.map((d) => d.id),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        setBlueprints((prev) =>
            prev.map((b) => {
                if (b.id !== blueprintId) return b;
                const next = { ...b, steps: [...b.steps, optimistic] };
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                return next;
            }),
        );
        const clearTimelineStep = pipelinePreviewStore.stage(user?.id, {
            kind: 'step',
            blueprintId,
            id: tempId,
            step: optimistic,
        });
        markPending(tempId);
        setStepDialogOpen(false);
        setStepDialogContext(null);
        setStepDialogData(null);

        enqueue({
            message: 'Step will be created',
            undo: true,
            onCommit: () =>
                PipelineService.addStep(blueprintId, body, tempId).then(
                    (step) => {
                        settleTempStep(blueprintId, tempId, step);
                        clearTimelineStep();
                        clearPending(tempId);
                    },
                    (err) => {
                        setBlueprints((prev) =>
                            prev.map((b) => {
                                if (b.id !== blueprintId) return b;
                                const next = { ...b, steps: b.steps.filter((s) => s.id !== tempId) };
                                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                                return next;
                            }),
                        );
                        clearTimelineStep();
                        clearPending(tempId);
                        if (err instanceof PipelineConflict) return;
                        stepDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to add step'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprintId) return b;
                        const next = { ...b, steps: b.steps.filter((s) => s.id !== tempId) };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
                clearTimelineStep();
                clearPending(tempId);
            },
            restore: () => {
                setStepDialogForceEnable(true);
                setStepDialogContext({ blueprintId, stepId: null });
                setStepDialogData(payload);
                setStepDialogOpen(true);
                stepDialogServerErrors.restore();
            },
        });
    };

    const handleSaveLinkStep = (payload: LinkStepDialogPayload) => {
        if (!linkStepDialogContext) return;
        const { blueprintId, stepId } = linkStepDialogContext;

        const body = {
            type: 'LINK' as const,
            name: payload.name,
            color: payload.color,
            link_blueprint_id: payload.linkBlueprintId,
            setting_async_mode: payload.setting_async_mode,
            setting_independent_form: payload.setting_independent_form,
            setting_forward_uploads: payload.setting_forward_uploads,
            setting_computed_columns: payload.setting_computed_columns,
            formula_data: payload.formula_data,
        };
        const link_blueprint = blueprints.find((b) => b.id === payload.linkBlueprintId);
        const linkBlueprintRef = link_blueprint ? { id: link_blueprint.id, name: link_blueprint.name } : null;

        if (stepId) {
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            const previous = blueprint?.steps.find((s) => s.id === stepId);
            if (!blueprint || !previous) return;

            const optimistic: PipelineStep = {
                ...previous,
                name: payload.name,
                color: payload.color,
                link_blueprint: linkBlueprintRef,
                setting_async_mode: payload.setting_async_mode,
                setting_independent_form: payload.setting_independent_form,
                setting_forward_uploads: payload.setting_forward_uploads,
                setting_computed_columns: payload.setting_computed_columns,
                formula_data: payload.formula_data,
            };

            setBlueprints((prev) =>
                prev.map((b) =>
                    b.id !== blueprintId
                        ? b
                        : {
                              ...b,
                              steps: b.steps.map((s) => (s.id === stepId ? optimistic : s)),
                          },
                ),
            );
            const finishPreview = pipelinePreviewStore.stage(user?.id, {
                kind: 'step',
                blueprintId,
                id: stepId,
                step: optimistic,
            });
            setLinkStepDialogOpen(false);
            setLinkStepDialogContext(null);
            setLinkStepDialogData(null);
            markPending(stepId, [previous.link_blueprint?.id, payload.linkBlueprintId]);

            enqueue({
                message: 'Step will be updated',
                undo: true,
                onCommit: () => {
                    return PipelineService.modifyStep(blueprintId, stepId, body).then(
                        (step) => {
                            setBlueprints((prev) =>
                                prev.map((b) =>
                                    b.id !== blueprintId
                                        ? b
                                        : {
                                              ...b,
                                              steps: b.steps.map((s) => (s.id === step.id ? step : s)),
                                          },
                                ),
                            );
                            socket.emitLocal('pipelines:step:modify', {
                                blueprint_id: blueprintId,
                                step,
                            });
                            finishPreview();
                            clearPending(stepId);
                        },
                        (err) => {
                            if (err instanceof PipelineConflict) {
                                finishPreview();
                                clearPending(stepId);
                                return;
                            }
                            setBlueprints((prev) =>
                                prev.map((b) =>
                                    b.id !== blueprintId
                                        ? b
                                        : {
                                              ...b,
                                              steps: b.steps.map((s) => (s.id === stepId ? previous : s)),
                                          },
                                ),
                            );
                            finishPreview();
                            clearPending(stepId);
                            linkStepDialogServerErrors.captureFailure(err);
                            enqueue({
                                message: failureMessage(err, 'Failed to update step'),
                                immediate: true,
                            });
                            throw err;
                        },
                    );
                },
                onUndo: () => {
                    setBlueprints((prev) =>
                        prev.map((b) =>
                            b.id !== blueprintId
                                ? b
                                : {
                                      ...b,
                                      steps: b.steps.map((s) => (s.id === stepId ? previous : s)),
                                  },
                        ),
                    );
                    finishPreview();
                    clearPending(stepId);
                },
                restore: () => {
                    setLinkStepDialogForceEnable(true);
                    setLinkStepDialogContext({ blueprintId, stepId });
                    setLinkStepDialogData(payload);
                    setLinkStepDialogOpen(true);
                    linkStepDialogServerErrors.restore();
                },
            });
            return;
        }

        const tempId = `temp_step_${Date.now()}`;
        const optimistic: PipelineStep = {
            id: tempId,
            position:
                Math.max(
                    -1,
                    ...(blueprints.find((b) => b.id === blueprintId)?.steps.map((step) => step.position) ?? []),
                ) + 1,
            name: payload.name,
            color: payload.color,
            type: 'LINK',
            duration: 0,
            setting_async_mode: payload.setting_async_mode,
            setting_inherit_time: false,
            setting_examine_timetable: false,
            setting_notify_doers: false,
            setting_choose_doer: false,
            setting_remarks: false,
            setting_form_submit: false,
            form_links: [],
            setting_file_upload: 'DISABLED',
            setting_record_location: false,
            setting_additional_duration: false,
            setting_utility_mode: false,
            setting_independent_form: payload.setting_independent_form,
            setting_forward_uploads: payload.setting_forward_uploads,
            setting_computed_columns: payload.setting_computed_columns,
            formula_data: payload.formula_data,
            setting_yes_action: 'CONTINUE_NEXT',
            setting_yes_jump_step_id: null,
            setting_no_action: 'STOP',
            setting_no_jump_step_id: null,
            setting_skip_action: 'CONTINUE_NEXT',
            setting_skip_jump_step_id: null,
            link_blueprint: linkBlueprintRef,
            doer_ids: [],
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        };

        setBlueprints((prev) =>
            prev.map((b) => {
                if (b.id !== blueprintId) return b;
                const next = { ...b, steps: [...b.steps, optimistic] };
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                return next;
            }),
        );
        const clearTimelineStep = pipelinePreviewStore.stage(user?.id, {
            kind: 'step',
            blueprintId,
            id: tempId,
            step: optimistic,
        });
        markPending(tempId, [payload.linkBlueprintId]);
        setLinkStepDialogOpen(false);
        setLinkStepDialogContext(null);
        setLinkStepDialogData(null);

        enqueue({
            message: 'Step will be created',
            undo: true,
            onCommit: () =>
                PipelineService.addStep(blueprintId, body, tempId).then(
                    (step) => {
                        settleTempStep(blueprintId, tempId, step);
                        clearTimelineStep();
                        clearPending(tempId);
                    },
                    (err) => {
                        setBlueprints((prev) =>
                            prev.map((b) => {
                                if (b.id !== blueprintId) return b;
                                const next = { ...b, steps: b.steps.filter((s) => s.id !== tempId) };
                                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                                return next;
                            }),
                        );
                        clearTimelineStep();
                        clearPending(tempId);
                        if (err instanceof PipelineConflict) return;
                        linkStepDialogServerErrors.captureFailure(err);
                        enqueue({
                            message: failureMessage(err, 'Failed to add step'),
                            immediate: true,
                        });
                        throw err;
                    },
                ),
            onUndo: () => {
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprintId) return b;
                        const next = { ...b, steps: b.steps.filter((s) => s.id !== tempId) };
                        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, next);
                        return next;
                    }),
                );
                clearTimelineStep();
                clearPending(tempId);
            },
            restore: () => {
                setLinkStepDialogForceEnable(true);
                setLinkStepDialogContext({ blueprintId, stepId: null });
                setLinkStepDialogData(payload);
                setLinkStepDialogOpen(true);
                linkStepDialogServerErrors.restore();
            },
        });
    };

    const handleRemoveStep = (blueprintId: string, stepId: string) => {
        const blueprint = blueprints.find((b) => b.id === blueprintId);
        const target = blueprint?.steps.find((s) => s.id === stepId);
        if (!blueprint || !target) return;

        setBlueprints((prev) =>
            prev.map((b) =>
                b.id !== blueprintId
                    ? b
                    : {
                          ...b,
                          steps: b.steps.filter((s) => s.id !== stepId),
                      },
            ),
        );
        const clearTimelineStep = pipelinePreviewStore.stage(user?.id, {
            kind: 'step',
            blueprintId,
            id: stepId,
            step: null,
        });
        markPending(stepId, [target.link_blueprint?.id]);

        const restoreStep = () => {
            setBlueprints((prev) =>
                prev.map((b) =>
                    b.id !== blueprintId
                        ? b
                        : {
                              ...b,
                              steps: [...b.steps, target].sort((a, c) => a.position - c.position),
                          },
                ),
            );
            clearTimelineStep();
        };

        enqueue({
            message: 'Step will be removed',
            undo: true,
            onCommit: () => {
                return PipelineService.removeStep(blueprintId, stepId).then(
                    () => {
                        socket.emitLocal('pipelines:step:remove', { blueprint_id: blueprintId, id: stepId });
                        clearTimelineStep();
                        clearPending(stepId);
                    },
                    (err) => {
                        if (err instanceof PipelineConflict) {
                            clearTimelineStep();
                            clearPending(stepId);
                            return;
                        }
                        restoreStep();
                        clearPending(stepId);
                        enqueue({
                            message: failureMessage(err, 'Failed to remove step'),
                            immediate: true,
                        });
                    },
                );
            },
            onUndo: () => {
                restoreStep();
                clearPending(stepId);
            },
        });
    };

    const handleSwapSteps = useCallback(
        (blueprintId: string, stepAId: string, stepBId: string) => {
            if (stepAId === stepBId) return;
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            const stepA = blueprint?.steps.find((s) => s.id === stepAId);
            const stepB = blueprint?.steps.find((s) => s.id === stepBId);
            if (!blueprint || !stepA || !stepB) return;

            const previousSteps = blueprint.steps;

            const swapPositions = (steps: PipelineStep[]) =>
                steps
                    .map((s) => {
                        if (s.id === stepAId) return { ...s, position: stepB.position };
                        if (s.id === stepBId) return { ...s, position: stepA.position };
                        return s;
                    })
                    .sort((a, c) => a.position - c.position);

            const swappedSteps = swapPositions([stepA, stepB]);
            setBlueprints((prev) =>
                prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: swapPositions(b.steps) })),
            );
            const finishPreview = pipelinePreviewStore.stage(
                ownerIdRef.current,
                ...swappedSteps.map((step) => ({ kind: 'step' as const, blueprintId, id: step.id, step })),
            );
            markPending(stepAId);
            markPending(stepBId);

            enqueue({
                message: 'Steps will be swapped',
                undo: true,
                onCommit: () => {
                    const expectedStepIds = [...previousSteps]
                        .sort((a, b) => a.position - b.position)
                        .map(({ id }) => id);
                    return PipelineService.swapSteps(blueprintId, stepAId, stepBId, expectedStepIds).then(
                        (steps) => {
                            socket.emitLocal('pipelines:step:swap', {
                                blueprint_id: blueprintId,
                                steps: steps.length > 0 ? steps : swappedSteps,
                            });
                            finishPreview();
                            clearPending(stepAId);
                            clearPending(stepBId);
                        },
                        (err) => {
                            if (err instanceof PipelineConflict) {
                                finishPreview();
                                clearPending(stepAId);
                                clearPending(stepBId);
                                return;
                            }
                            setBlueprints((prev) =>
                                prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: previousSteps })),
                            );
                            finishPreview();
                            clearPending(stepAId);
                            clearPending(stepBId);
                            enqueue({
                                message: failureMessage(err, 'Failed to swap steps'),
                                immediate: true,
                            });
                        },
                    );
                },
                onUndo: () => {
                    setBlueprints((prev) =>
                        prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: previousSteps })),
                    );
                    finishPreview();
                    clearPending(stepAId);
                    clearPending(stepBId);
                },
            });
        },
        [blueprints, enqueue, markPending, clearPending],
    );

    const handleMoveSteps = useCallback(
        (blueprintId: string, draggedStepId: string, targetStepId: string) => {
            if (draggedStepId === targetStepId) return;
            const blueprint = blueprints.find((b) => b.id === blueprintId);
            if (!blueprint) return;

            const ordered = [...blueprint.steps].sort((a, c) => a.position - c.position);
            const orderedIds = ordered.map((s) => s.id);
            if (!orderedIds.includes(draggedStepId) || !orderedIds.includes(targetStepId)) return;

            const withoutDragged = orderedIds.filter((id) => id !== draggedStepId);
            const targetIndex = withoutDragged.indexOf(targetStepId);
            const newOrder = [
                ...withoutDragged.slice(0, targetIndex),
                draggedStepId,
                ...withoutDragged.slice(targetIndex),
            ];

            const stepById = new Map(ordered.map((s) => [s.id, s]));
            const changedIds = newOrder.filter((id, i) => stepById.get(id)!.position !== i);
            if (changedIds.length === 0) return;

            const previousSteps = blueprint.steps;
            const nextSteps = blueprint.steps
                .map((s) => {
                    const newPosition = newOrder.indexOf(s.id);
                    return newPosition === s.position ? s : { ...s, position: newPosition };
                })
                .sort((a, c) => a.position - c.position);

            const changedNextSteps = nextSteps.filter((s) => changedIds.includes(s.id));

            setBlueprints((prev) => prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: nextSteps })));
            const finishPreview = pipelinePreviewStore.stage(
                ownerIdRef.current,
                ...changedNextSteps.map((step) => ({ kind: 'step' as const, blueprintId, id: step.id, step })),
            );
            changedIds.forEach((id) => markPending(id));

            enqueue({
                message: 'Step will be moved',
                undo: true,
                onCommit: () => {
                    return PipelineService.moveStep(blueprintId, draggedStepId, targetStepId, orderedIds).then(
                        (steps) => {
                            socket.emitLocal('pipelines:step:swap', {
                                blueprint_id: blueprintId,
                                steps: steps.length > 0 ? steps : changedNextSteps,
                            });
                            finishPreview();
                            changedIds.forEach(clearPending);
                        },
                        (err) => {
                            if (err instanceof PipelineConflict) {
                                finishPreview();
                                changedIds.forEach(clearPending);
                                return;
                            }
                            setBlueprints((prev) =>
                                prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: previousSteps })),
                            );
                            finishPreview();
                            changedIds.forEach(clearPending);
                            enqueue({
                                message: failureMessage(err, 'Failed to move step'),
                                immediate: true,
                            });
                        },
                    );
                },
                onUndo: () => {
                    setBlueprints((prev) =>
                        prev.map((b) => (b.id !== blueprintId ? b : { ...b, steps: previousSteps })),
                    );
                    finishPreview();
                    changedIds.forEach(clearPending);
                },
            });
        },
        [blueprints, enqueue, markPending, clearPending],
    );

    const blueprintOptions = useMemo(
        () => blueprints.filter((b) => !isTempId(b.id)).map((b) => ({ label: b.name, value: b.id })),
        [blueprints],
    );

    const linkStepBlueprintOptions = useMemo(() => {
        return linkStepDialogContext
            ? blueprintOptions.filter((o) =>
                  canLinkToBlueprint(
                      blueprints,
                      linkStepDialogContext.blueprintId,
                      o.value,
                      linkStepDialogContext.stepId ?? undefined,
                  ),
              )
            : blueprintOptions;
    }, [blueprintOptions, blueprints, linkStepDialogContext]);

    const linkStepHostBlueprintId = linkStepDialogContext?.blueprintId ?? null;

    const projectBlueprintOptions = useMemo(
        () =>
            blueprints
                .filter((b) => !isTempId(b.id) && b.parents.length === 0)
                .map((b) => ({ label: b.name, value: b.id })),
        [blueprints],
    );

    const visibleProjects = useMemo(() => projects.filter((p) => !isTempId(p.id)), [projects]);

    const pendingProjectBlueprintIds = useMemo(
        () => new Set(Object.keys(pendingProjectsByBlueprint)),
        [pendingProjectsByBlueprint],
    );

    const employeeById = useMemo(() => new Map(employees.map((person) => [person.id, person])), [employees]);
    const findPerson = useCallback((id: string) => employeeById.get(id), [employeeById]);
    const availableBlueprints = useMemo(
        () =>
            blueprintList
                ? blueprints.filter(
                      (blueprint) =>
                          blueprintList.ids.has(blueprint.id) ||
                          liveBlueprintIds.has(blueprint.id) ||
                          isTempId(blueprint.id),
                  )
                : blueprints,
        [blueprintList, blueprints, liveBlueprintIds],
    );

    const matchingBlueprints = blueprintSearch.matchingItems;
    const currentBlueprints = useMemo(() => {
        const keywords = searchKeywords(blueprintSearch.query);
        const timeZone = import.meta.env.VITE_TIMEZONE;
        const matched = blueprintSearch.query
            ? matchingBlueprints(
                  blueprints,
                  (blueprint) =>
                      keywords.length > 0 &&
                      matchesSearchFields(
                          keywords,
                          blueprintSearchFields(
                              {
                                  ...blueprint,
                                  project_names: [
                                      ...(blueprint.project_names ?? []),
                                      ...projects
                                          .filter(({ blueprint: base }) => base.id === blueprint.id)
                                          .map(({ name }) => name),
                                  ],
                              },
                              timeZone,
                              findPerson,
                          ),
                      ),
                  pendingIds,
              )
            : availableBlueprints;
        return sortPipelineNames(matched, filters.order);
    }, [
        availableBlueprints,
        blueprints,
        projects,
        blueprintSearch.query,
        matchingBlueprints,
        filters.order,
        findPerson,
        pendingIds,
    ]);
    const currentBlueprintsHasNext = blueprintSearch.query
        ? blueprintSearch.result?.pagination.has_next
        : blueprintList?.hasNext;
    const currentLoadMoreBlueprints = blueprintSearch.query ? blueprintSearch.loadMore : handleLoadMoreBlueprints;

    const matchingProjects = projectSearch.matchingItems;
    const currentProjects = useMemo(() => {
        if (!projectSearch.query) return sortPipelineNames(projects, filters.order);
        const keywords = searchKeywords(projectSearch.query);
        const timeZone = import.meta.env.VITE_TIMEZONE;
        return sortPipelineNames(
            withLiveProjectForms(
                matchingProjects(
                    projects,
                    (project) =>
                        keywords.length > 0 &&
                        matchesSearchFields(keywords, projectSearchFields(project, timeZone, findPerson)),
                    pendingIds,
                ),
                blueprints,
            ),
            filters.order,
        );
    }, [matchingProjects, projectSearch.query, blueprints, projects, filters.order, findPerson, pendingIds]);
    const currentProjectsHasNext = projectSearch.query ? projectSearch.result?.pagination.has_next : projectsHasNext;
    const currentLoadMoreProjects = projectSearch.query ? projectSearch.loadMore : handleLoadMoreProjects;

    const blueprintDialogFormType: DialogFormType = modifyingBlueprintId ? 'modify' : 'create';

    const stepDialogAllSteps = useMemo(
        () =>
            (blueprints.find((b) => b.id === stepDialogContext?.blueprintId)?.steps ?? []).map((s) => ({
                id: s.id,
                position: s.position,
                name: s.name,
                color: s.color,
                yesJumpStepId: s.setting_yes_jump_step_id,
                noJumpStepId: s.setting_no_jump_step_id,
                skipJumpStepId: s.setting_skip_jump_step_id,
            })),
        [blueprints, stepDialogContext?.blueprintId],
    );
    const stepDialogCurrentStepId = stepDialogContext?.stepId ?? undefined;

    const liveBlueprintDialogData = useMemo(() => {
        if (!blueprintDialogOpen || blueprintDialogForceEnable || !modifyingBlueprintId) return blueprintDialogData;
        const target = blueprints.find((b) => b.id === modifyingBlueprintId);
        return target ? toBlueprintDialogPayload(target) : blueprintDialogData;
    }, [blueprintDialogOpen, blueprintDialogForceEnable, modifyingBlueprintId, blueprints, blueprintDialogData]);

    const liveModifyProjectDialogData = useMemo(() => {
        if (!modifyProjectDialogOpen || modifyProjectDialogForceEnable || !modifyingProjectId)
            return modifyProjectDialogData;
        const target =
            projects.find((p) => p.id === modifyingProjectId) ??
            projectSearchResults?.find((p) => p.id === modifyingProjectId);
        return target ? toModifyProjectPayload(target, employees) : modifyProjectDialogData;
    }, [
        modifyProjectDialogOpen,
        modifyProjectDialogForceEnable,
        modifyingProjectId,
        projects,
        projectSearchResults,
        employees,
        modifyProjectDialogData,
    ]);

    const liveStep = useMemo(() => {
        const editingExistingStep =
            stepDialogOpen &&
            stepDialogMode === 'edit' &&
            stepDialogFormType === 'modify' &&
            !stepDialogForceEnable &&
            !!stepDialogContext?.stepId;
        if (!editingExistingStep) return null;
        const step = blueprints
            .find((b) => b.id === stepDialogContext.blueprintId)
            ?.steps.find((s) => s.id === stepDialogContext.stepId);
        return step && step.type !== 'LINK' ? step : null;
    }, [stepDialogOpen, stepDialogMode, stepDialogFormType, stepDialogForceEnable, stepDialogContext, blueprints]);
    const liveStepDialogData = useMemo(
        () => (liveStep ? toStepDialogPayload(liveStep, employees) : stepDialogData),
        [liveStep, employees, stepDialogData],
    );
    const liveStepDialogIsFirstStep = liveStep ? liveStep.position === 0 : stepDialogIsFirstStep;
    const liveStepDialogNumber = liveStep ? liveStep.position + 1 : stepDialogNumber;

    const liveLinkStep = useMemo(() => {
        const editingExistingStep =
            linkStepDialogOpen &&
            linkStepDialogMode === 'edit' &&
            linkStepDialogFormType === 'modify' &&
            !linkStepDialogForceEnable &&
            !!linkStepDialogContext?.stepId;
        if (!editingExistingStep) return null;
        const step = blueprints
            .find((b) => b.id === linkStepDialogContext.blueprintId)
            ?.steps.find((s) => s.id === linkStepDialogContext.stepId);
        return step && step.type === 'LINK' ? step : null;
    }, [
        linkStepDialogOpen,
        linkStepDialogMode,
        linkStepDialogFormType,
        linkStepDialogForceEnable,
        linkStepDialogContext,
        blueprints,
    ]);
    const liveLinkStepDialogData = useMemo(
        () => (liveLinkStep ? toLinkStepDialogPayload(liveLinkStep) : linkStepDialogData),
        [liveLinkStep, linkStepDialogData],
    );
    const liveLinkStepDialogNumber = liveLinkStep ? liveLinkStep.position + 1 : linkStepDialogNumber;

    return {
        ...pipelinesRepeating,
        modifyingBlueprintId,
        modifyingFormBlueprintId,
        modifyingProjectId,
        stepDialogContext,
        linkStepDialogContext,
        canWrite,
        writeLocked,
        tab,
        setTab,
        blueprints,
        pendingIds,
        pendingFormIds: pendingForm.ids,
        pendingProjectBlueprintIds,
        blueprintDialogOpen,
        setBlueprintDialogOpen,
        blueprintDialogData: liveBlueprintDialogData,
        blueprintDialogServerErrors: blueprintDialogServerErrors.serverErrors,
        blueprintDialogFormType,
        blueprintDialogForceEnable,
        handleFabClick,
        handleFabLongPress,
        importFileInputRef,
        handleImportFileChange,
        handleSaveBlueprint,
        handleRemoveBlueprint,
        handleExportBlueprint,
        openModifyBlueprint,
        formDialogOpen,
        formDialogForceEnable,
        setFormDialogOpen,
        formDialogData,
        formDialogRequiresDuration,
        formDialogRequiresSerial,
        formDialogReservedLabels,
        openModifyForm,
        handleSaveForm,
        stepDialogOpen,
        setStepDialogOpen,
        stepDialogMode,
        stepDialogFormType,
        stepDialogForceEnable,
        stepDialogData: liveStepDialogData,
        stepViewRecord,
        stepDialogAllSteps,
        stepDialogCurrentStepId,
        stepDialogIsFirstStep: liveStepDialogIsFirstStep,
        stepDialogNumber: liveStepDialogNumber,
        stepDialogServerErrors: stepDialogServerErrors.serverErrors,
        openAddStep,
        openModifyStep,
        openPreviewStep,
        handleSaveStep,
        handleRemoveStep,
        handleSwapSteps,
        handleMoveSteps,
        linkStepDialogOpen,
        setLinkStepDialogOpen,
        linkStepDialogMode,
        linkStepDialogFormType,
        linkStepDialogForceEnable,
        linkStepDialogData: liveLinkStepDialogData,
        linkStepViewRecord,
        linkStepDialogNumber: liveLinkStepDialogNumber,
        linkStepDialogServerErrors: linkStepDialogServerErrors.serverErrors,
        openAddLinkStep,
        handleSaveLinkStep,
        linkStepBlueprintOptions,
        linkStepHostBlueprintId,
        blueprintOptions,
        projectBlueprintOptions,
        currentBlueprints,
        currentBlueprintsHasNext,
        currentLoadMoreBlueprints,
        projects,
        visibleProjects,
        currentProjects,
        currentProjectsHasNext,
        currentLoadMoreProjects,
        projectDialogOpen,
        setProjectDialogOpen,
        projectDialogServerErrors: projectDialogServerErrors.serverErrors,
        projectDialogCreateData,
        handleSaveProject,
        handleRemoveProject,
        openModifyProject,
        modifyProjectDialogOpen,
        setModifyProjectDialogOpen,
        modifyProjectDialogData: liveModifyProjectDialogData,
        modifyProjectDialogForceEnable,
        modifyProjectDialogServerErrors: modifyProjectDialogServerErrors.serverErrors,
        handleModifyProject,
    };
}
