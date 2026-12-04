import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useIsDesktop } from 'hooks/useResponsive';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import {
    forgetChainlistProject,
    keepChainlistSlots,
    restoreChainlistSlots,
} from 'features/chainlists/shared/utility/slots';
import {
    removeCachedTimeline,
    removeCachedTimelinesExcept,
} from 'features/chainlists/timeline/series/TimelineView.cache';
import { useSocketReconnectTick } from 'hooks/useSocketReconnectTick';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useHasWriteAccess, useModuleMode, useAuthContext } from 'providers/AuthProvider';
import { useAppBar } from 'providers/LayoutProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { TimelineSlotHandle, TimelineSlotState } from 'features/chainlists/timeline/series/TimelineView.types';
import { countActionablePoints } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type {
    BlueprintOption,
    WorkspaceSlotHandle,
    WorkspaceSlotState,
} from 'features/chainlists/workspace/series/WorkspaceView.types';
import { collectDescendantIds } from 'features/chainlists/workspace/series/WorkspaceView.model';
import { usePipelinePreviews } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import { ChainlistTimelineService } from 'features/chainlists/shared/service/ChainlistTimelineService';
import {
    getCachedBlueprints,
    cacheBlueprint,
    removeCachedBlueprint,
    getCachedProjects,
    cacheProject,
    removeCachedProject,
    reconcileCachedBlueprints,
    reconcileCachedProjects,
} from './ChainlistsLayout.cache';
import { readTabId } from 'utils/tabs';
import {
    buildTabs,
    canSeeProject,
    DEFAULT_TIMELINE_TABS,
    MAX_TIMELINE_TABS,
    WORKSPACE_TAB,
    WORKSPACE_TAB_ID,
    ALL_TAB_IDS,
    timelineTabId,
    timelinePositionFromTabId,
    closeTimelineTab,
    dropTimelineTab,
} from './ChainlistsLayout.model';
import { failureMessage } from 'services/apiClient';
import { useTimelineNavigation } from './useTimelineNavigation';

export function useChainlistsLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('CHAINLISTS');
    const { query, filters, register, setHintText, setEnabled, onSearch } = appBar.search;
    const { page, params } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('CHAINLISTS');
    const hasWriteAccess = useHasWriteAccess('CHAINLISTS');
    const { user } = useAuthContext();
    const currentEmployeeId = user?.id ?? null;
    const isDesktop = useIsDesktop();

    const scoped = useScopedStorage();
    const [tab, setTabState] = useState(() =>
        readTabId(ALL_TAB_IDS, scoped.get(ScopedKey.tab.chainlist, WORKSPACE_TAB_ID)),
    );
    const setTab = useCallback(
        (next: string) => {
            const id = readTabId(ALL_TAB_IDS, next);
            startTransition(() => setTabState(id));
            scoped.set(ScopedKey.tab.chainlist, id);
        },
        [scoped],
    );

    const [slotOrder, setSlotOrder] = useState<number[]>(() => {
        if (!currentEmployeeId) return Array.from({ length: DEFAULT_TIMELINE_TABS }, (_, i) => i);
        const restoredCount = restoreChainlistSlots(currentEmployeeId, MAX_TIMELINE_TABS).length;
        if (restoredCount === 0) return Array.from({ length: DEFAULT_TIMELINE_TABS }, (_, i) => i);
        const ids = Array.from({ length: restoredCount }, (_, i) => i);
        return restoredCount < MAX_TIMELINE_TABS ? [...ids, restoredCount] : ids;
    });
    const initialProjectIdsRef = useRef<Record<number, string>>(
        (() => {
            if (!currentEmployeeId) return {};
            const map: Record<number, string> = {};
            restoreChainlistSlots(currentEmployeeId, MAX_TIMELINE_TABS).forEach((id, i) => {
                map[i] = id;
            });
            return map;
        })(),
    );
    const consumedInitialSlotsRef = useRef<Set<number>>(new Set());
    useEffect(() => {
        keepChainlistSlots(false);
        return () => keepChainlistSlots(true);
    }, []);
    const getInitialProjectId = (slotIndex: number): string | null =>
        consumedInitialSlotsRef.current.has(slotIndex) ? null : (initialProjectIdsRef.current[slotIndex] ?? null);

    const isTimelineTab = tab !== WORKSPACE_TAB_ID;

    useEffect(() => {
        if (!isDesktop && isTimelineTab) setTab(WORKSPACE_TAB_ID);
        else if (isTimelineTab && timelinePositionFromTabId(tab) >= slotOrder.length) {
            setTab(timelineTabId(slotOrder.length - 1));
        }
    }, [isDesktop, isTimelineTab, tab, slotOrder.length, setTab]);

    const [confirmedBlueprints, setBlueprints] = useState<ChainlistBlueprintData[]>([]);
    const [hasFreshBlueprints, setHasFreshBlueprints] = useState(false);
    const [confirmedProjects, setProjects] = useState<ChainlistProjectData[]>([]);
    const { blueprints, projects, pendingIds } = usePipelinePreviews(
        confirmedBlueprints,
        confirmedProjects,
        currentEmployeeId,
    );
    const fetchedRef = useRef(false);
    const optionsRevision = useRef(0);
    const ownerIdRef = useRef(currentEmployeeId);
    const hasFreshBlueprintsRef = useRef(false);
    const hasFreshProjectsRef = useRef(false);
    const blueprintsRef = useRef(blueprints);
    blueprintsRef.current = blueprints;
    const hasWriteAccessRef = useRef(hasWriteAccess);
    hasWriteAccessRef.current = hasWriteAccess;
    useEffect(() => {
        ownerIdRef.current = currentEmployeeId;
    }, [currentEmployeeId]);

    useEffect(() => {
        if (!currentEmployeeId) return;
        let cancelled = false;
        getCachedBlueprints(currentEmployeeId).then((cached) => {
            if (cancelled || hasFreshBlueprintsRef.current || cached.length === 0) return;
            startTransition(() => setBlueprints((prev) => mergeById(prev, cached)));
        });
        return () => {
            cancelled = true;
        };
    }, [currentEmployeeId]);

    useEffect(() => {
        if (!currentEmployeeId) return;
        let cancelled = false;
        getCachedProjects(currentEmployeeId).then((cached) => {
            if (cancelled || hasFreshProjectsRef.current || cached.length === 0) return;
            startTransition(() => setProjects((prev) => mergeById(prev, cached)));
        });
        return () => {
            cancelled = true;
        };
    }, [currentEmployeeId]);

    const [slotStates, setSlotStates] = useState<Record<number, TimelineSlotState>>({});
    const timelineHandleRefs = useRef<(TimelineSlotHandle | null)[]>([]);
    const handleSlotStateChange = useCallback((slotIndex: number, state: TimelineSlotState) => {
        setSlotStates((prev) => ({ ...prev, [slotIndex]: state }));
    }, []);

    const [workspaceState, setWorkspaceState] = useState<WorkspaceSlotState | null>(null);
    const workspaceHandleRef = useRef<WorkspaceSlotHandle>(null);
    const handleWorkspaceStateChange = useCallback((state: WorkspaceSlotState) => {
        setWorkspaceState(state);
    }, []);

    const autoExtendedFromLengthRef = useRef<number | null>(null);
    useEffect(() => {
        if (!isDesktop) return;
        if (slotOrder.length >= MAX_TIMELINE_TABS) return;
        const lastSlotIndex = slotOrder[slotOrder.length - 1];
        if (!slotStates[lastSlotIndex]?.selectedProject) return;
        if (autoExtendedFromLengthRef.current === slotOrder.length) return;
        const nextIndex = Array.from({ length: MAX_TIMELINE_TABS }, (_, i) => i).find((i) => !slotOrder.includes(i));
        if (nextIndex === undefined) return;
        autoExtendedFromLengthRef.current = slotOrder.length;
        setSlotOrder([...slotOrder, nextIndex]);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDesktop, slotStates[slotOrder[slotOrder.length - 1]]?.selectedProject?.id, slotOrder]);

    const timelinePosition = Math.min(isTimelineTab ? timelinePositionFromTabId(tab) : -1, slotOrder.length - 1);
    const currentTimelineSlotIndex = isTimelineTab ? slotOrder[timelinePosition] : undefined;
    const currentTimelineState =
        currentTimelineSlotIndex !== undefined ? slotStates[currentTimelineSlotIndex] : undefined;

    const slotOrderRef = useRef(slotOrder);
    slotOrderRef.current = slotOrder;
    const slotStatesRef = useRef(slotStates);
    slotStatesRef.current = slotStates;
    const timelinePositionRef = useRef(timelinePosition);
    timelinePositionRef.current = timelinePosition;

    const otherSelectedProjectIds = useMemo(
        () =>
            new Set(
                slotOrder
                    .filter((_, i) => i !== timelinePosition)
                    .map((idx) => slotStates[idx]?.selectedProject?.id)
                    .filter((id): id is string => !!id),
            ),
        [slotOrder, slotStates, timelinePosition],
    );

    const timelineDialogProjects = useMemo(
        () => projects.filter((p) => !otherSelectedProjectIds.has(p.id)),
        [projects, otherSelectedProjectIds],
    );

    const clearSlotStates = (indexes: number[]) => {
        if (indexes.length === 0) return;
        setSlotStates((prev) => {
            const next = { ...prev };
            for (const idx of indexes) delete next[idx];
            return next;
        });
    };

    const handleCloseTimeline = () => {
        if (currentTimelineSlotIndex !== undefined) {
            timelineHandleRefs.current[currentTimelineSlotIndex]?.clearSelectedProject();
        }
        const closed = closeTimelineTab(slotOrder, timelinePosition);
        const nextTab = timelineTabId(closed.position);
        autoExtendedFromLengthRef.current = null;
        if (currentTimelineSlotIndex !== undefined) clearSlotStates([currentTimelineSlotIndex]);
        setSlotOrder(closed.slotOrder);
        setTabState(nextTab);
        scoped.set(ScopedKey.tab.chainlist, nextTab);
    };

    useEffect(() => {
        if (isDesktop) return;
        slotOrderRef.current.forEach((idx) => {
            if (slotStatesRef.current[idx]?.selectedProject) timelineHandleRefs.current[idx]?.clearSelectedProject();
        });
        if (slotOrderRef.current.length > DEFAULT_TIMELINE_TABS) {
            autoExtendedFromLengthRef.current = null;
            clearSlotStates(slotOrderRef.current.filter((idx) => idx >= DEFAULT_TIMELINE_TABS));
            setSlotOrder(Array.from({ length: DEFAULT_TIMELINE_TABS }, (_, i) => i));
        }
    }, [isDesktop]);

    const blueprintOptions: BlueprintOption[] = useMemo(() => {
        if (!currentEmployeeId) return [];
        return blueprints
            .filter((b) => b.parents.length === 0)
            .filter((root) => {
                const familyIds = collectDescendantIds(blueprints, root.id);
                return blueprints
                    .filter((b) => familyIds.has(b.id))
                    .some((b) => b.steps.some((s) => (s.doer_ids ?? []).includes(currentEmployeeId)));
            })
            .map((b) => ({ id: b.id, name: b.name }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [blueprints, currentEmployeeId]);

    const tabs = useMemo(() => buildTabs(slotOrder.length, isDesktop), [slotOrder.length, isDesktop]);

    const tabsWithBadges = useMemo(
        () =>
            tabs.map((t) => {
                if (t.id === WORKSPACE_TAB_ID) return { ...t, badge: workspaceState?.tasks.length ?? 0 };
                const position = timelinePositionFromTabId(t.id);
                const slotIndex = slotOrder[position];
                const slotState = slotIndex !== undefined ? slotStates[slotIndex] : undefined;
                const badge = slotState?.selectedProject
                    ? countActionablePoints(slotState.rows, slotState.steps, currentEmployeeId)
                    : 0;
                return { ...t, badge };
            }),
        [tabs, slotOrder, slotStates, currentEmployeeId, workspaceState],
    );

    const timelineShowing = isTimelineTab && !!currentTimelineState?.selectedProject;
    const workspaceShowing = tab === WORKSPACE_TAB_ID && !!workspaceState?.selectedBlueprint;
    const activeShowing = isTimelineTab ? timelineShowing : workspaceShowing;
    const hintForTab = tabs.find((t) => t.id === tab)?.hint ?? WORKSPACE_TAB.hint;
    const searchEnabledForTab = activeShowing;

    if (page === 'CHAINLISTS') {
        register({
            searchEnabled: searchEnabledForTab,
            filtersEnabled: searchEnabledForTab,
            filtersPersistent: true,
            hint: hintForTab,
        });
    }

    useEffect(() => {
        if (page !== 'CHAINLISTS') return;
        setEnabled(searchEnabledForTab ? { filter: { persistent: true } } : false);
        setHintText(hintForTab);
    }, [searchEnabledForTab, hintForTab, tab, page, setEnabled, setHintText]);

    onSearch((q, f) => {
        if (isTimelineTab) {
            if (currentTimelineSlotIndex !== undefined) {
                timelineHandleRefs.current[currentTimelineSlotIndex]?.searchRows(q.trim(), f.order, f.year);
            }
        } else {
            workspaceHandleRef.current?.searchTasks(q.trim(), f.order, f.year);
        }
    });

    useEffect(() => {
        if (query.trim()) return;
        timelineHandleRefs.current.forEach((handle) => handle?.searchRows('', filters.order, filters.year));
        workspaceHandleRef.current?.searchTasks('', filters.order, filters.year);
    }, [query, filters.order, filters.year]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = false;
    }, [reconnectTick]);

    useEffect(() => {
        if (page !== 'CHAINLISTS' || fetchedRef.current) return;
        fetchedRef.current = true;
        const loadOptions = async (): ReturnType<typeof ChainlistTimelineService.getOptions> => {
            const revision = optionsRevision.current;
            const result = await ChainlistTimelineService.getOptions();
            return revision === optionsRevision.current ? result : loadOptions();
        };
        loadOptions()
            .then(({ blueprints, projects }) => {
                hasFreshBlueprintsRef.current = true;
                hasFreshProjectsRef.current = true;
                startTransition(() => {
                    setBlueprints((prev) => replaceByIdStable(prev, blueprints, jsonEqual));
                    setHasFreshBlueprints(true);
                    setProjects((prev) => replaceByIdStable(prev, projects, jsonEqual));
                });
                if (ownerIdRef.current) {
                    void reconcileCachedBlueprints(ownerIdRef.current, blueprints);
                    void reconcileCachedProjects(ownerIdRef.current, projects);
                    void removeCachedTimelinesExcept(ownerIdRef.current, new Set(projects.map((p) => p.id)));
                }
            })
            .catch((error) => {
                fetchedRef.current = false;
                enqueue({ message: failureMessage(error, 'Failed to load timeline options') });
            });
    }, [page, enqueue, reconnectTick]);

    const removeProjectAndSlot = (id: string, slotIndex?: number) => {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        if (ownerIdRef.current) {
            void removeCachedProject(ownerIdRef.current, id);
            void removeCachedTimeline(ownerIdRef.current, id);
            forgetChainlistProject(ownerIdRef.current, id);
        }

        const currentSlotOrder = slotOrderRef.current;
        const currentSlotStates = slotStatesRef.current;
        const removedPosition =
            slotIndex !== undefined
                ? currentSlotOrder.indexOf(slotIndex)
                : currentSlotOrder.findIndex((idx) => currentSlotStates[idx]?.selectedProjectId === id);
        if (removedPosition === -1 || currentSlotOrder.length <= 1) return;
        const currentPosition = timelinePositionRef.current;
        const dropped = dropTimelineTab(currentSlotOrder, removedPosition, currentPosition);
        autoExtendedFromLengthRef.current = null;
        clearSlotStates([currentSlotOrder[removedPosition]!]);
        setSlotOrder(dropped.slotOrder);
        if (currentPosition === -1 || dropped.position === currentPosition) return;
        const nextTab = timelineTabId(dropped.position);
        setTabState(nextTab);
        scoped.set(ScopedKey.tab.chainlist, nextTab);
    };

    const handleTimelineUnavailable = (slotIndex: number, id: string) => {
        const shownId = slotStatesRef.current[slotIndex]?.selectedProject?.id;
        removeProjectAndSlot(id, !shownId || shownId === id ? slotIndex : undefined);
    };

    useSocketEvents(
        {
            'pipelines:blueprint:create': ({ blueprint }) => {
                optionsRevision.current++;
                if (!fetchedRef.current) return;
                setBlueprints((prev) => (prev.some((b) => b.id === blueprint.id) ? prev : [blueprint, ...prev]));
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, blueprint);
            },

            'pipelines:blueprint:modify': ({ blueprint }) => {
                optionsRevision.current++;
                setBlueprints((prev) => prev.map((b) => (b.id === blueprint.id ? blueprint : b)));
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, blueprint);
            },

            'pipelines:blueprint:remove': ({ id }) => {
                optionsRevision.current++;
                setBlueprints((prev) => prev.filter((b) => b.id !== id));
                if (ownerIdRef.current) void removeCachedBlueprint(ownerIdRef.current, id);
            },

            'pipelines:step:create': ({ blueprint_id, step }) => {
                optionsRevision.current++;
                let updatedBlueprint: ChainlistBlueprintData | undefined;
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id || b.steps.some((s) => s.id === step.id)) return b;
                        updatedBlueprint = { ...b, steps: [...b.steps, step].sort((a, b) => a.position - b.position) };
                        return updatedBlueprint;
                    }),
                );
                if (ownerIdRef.current && updatedBlueprint) void cacheBlueprint(ownerIdRef.current, updatedBlueprint);
            },

            'pipelines:step:modify': ({ blueprint_id, step }) => {
                optionsRevision.current++;
                let updatedBlueprint: ChainlistBlueprintData | undefined;
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        updatedBlueprint = { ...b, steps: b.steps.map((s) => (s.id === step.id ? step : s)) };
                        return updatedBlueprint;
                    }),
                );
                if (ownerIdRef.current && updatedBlueprint) void cacheBlueprint(ownerIdRef.current, updatedBlueprint);
            },

            'pipelines:step:remove': ({ blueprint_id, id }) => {
                optionsRevision.current++;
                let updatedBlueprint: ChainlistBlueprintData | undefined;
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        updatedBlueprint = { ...b, steps: b.steps.filter((s) => s.id !== id) };
                        return updatedBlueprint;
                    }),
                );
                if (ownerIdRef.current && updatedBlueprint) void cacheBlueprint(ownerIdRef.current, updatedBlueprint);
            },

            'pipelines:step:swap': ({ blueprint_id, steps }) => {
                optionsRevision.current++;
                let updatedBlueprint: ChainlistBlueprintData | undefined;
                setBlueprints((prev) =>
                    prev.map((b) => {
                        if (b.id !== blueprint_id) return b;
                        const merged = b.steps.map((s) => steps.find((u) => u.id === s.id) ?? s);
                        updatedBlueprint = { ...b, steps: merged.sort((a, c) => a.position - c.position) };
                        return updatedBlueprint;
                    }),
                );
                if (ownerIdRef.current && updatedBlueprint) void cacheBlueprint(ownerIdRef.current, updatedBlueprint);
            },

            'pipelines:project:create': ({ project }) => {
                optionsRevision.current++;
                if (!fetchedRef.current) return;
                if (!canSeeProject(project, blueprintsRef.current, ownerIdRef.current, hasWriteAccessRef.current))
                    return;
                const next = { ...project, form_settings: {} };
                setProjects((prev) => (prev.some((p) => p.id === project.id) ? prev : [next, ...prev]));
                if (ownerIdRef.current) void cacheProject(ownerIdRef.current, next);
            },

            'pipelines:project:modify': ({ project }) => {
                optionsRevision.current++;
                let updatedProject: ChainlistProjectData | undefined;
                setProjects((prev) =>
                    prev.map((p) => {
                        if (p.id !== project.id) return p;
                        updatedProject = { ...p, ...project, form_settings: p.form_settings };
                        return updatedProject;
                    }),
                );
                if (ownerIdRef.current && updatedProject) void cacheProject(ownerIdRef.current, updatedProject);
            },

            'chainlists:project:form-setting:modify': ({
                project_id,
                blueprint_id,
                setting_internal_form_enabled,
                setting_external_form_enabled,
                setting_password_protect_form,
            }) => {
                let updatedProject: ChainlistProjectData | undefined;
                setProjects((prev) =>
                    prev.map((p) => {
                        if (p.id !== project_id) return p;
                        updatedProject = {
                            ...p,
                            form_settings: {
                                ...p.form_settings,
                                [blueprint_id]: {
                                    setting_internal_form_enabled,
                                    setting_external_form_enabled,
                                    setting_password_protect_form: setting_password_protect_form ?? null,
                                },
                            },
                        };
                        return updatedProject;
                    }),
                );
                if (ownerIdRef.current && updatedProject) void cacheProject(ownerIdRef.current, updatedProject);
            },

            'pipelines:project:remove': ({ id }) => {
                optionsRevision.current++;
                const index = slotOrderRef.current.find(
                    (slot) => slotStatesRef.current[slot]?.selectedProjectId === id,
                );
                if (index !== undefined) timelineHandleRefs.current[index]?.clearSelectedProject();
                removeProjectAndSlot(id, index);
            },

            'chainlists:project:access:granted': ({ project }) => {
                if (!fetchedRef.current) return;
                setProjects((prev) => (prev.some((p) => p.id === project.id) ? prev : [project, ...prev]));
                if (ownerIdRef.current) void cacheProject(ownerIdRef.current, project);
            },

            'chainlists:project:access:revoked': ({ id }) => {
                removeProjectAndSlot(id);
            },
        },
        [],
    );

    const handleFabClick = () => {
        if (isTimelineTab) {
            if (currentTimelineSlotIndex !== undefined)
                timelineHandleRefs.current[currentTimelineSlotIndex]?.openDialog();
        } else {
            workspaceHandleRef.current?.openDialog();
        }
    };

    const { handleSelectTab, handleSelectTimeline } = useTimelineNavigation({
        setTab,
        slotOrder,
        slotStates,
        currentTimelineSlotIndex,
        timelineHandleRefs,
        activeTimelineKey:
            isDesktop && page === 'CHAINLISTS' && currentTimelineState?.selectedProject
                ? `${currentTimelineSlotIndex}:${currentTimelineState.selectedProject.id}`
                : null,
        navigationEntry: params,
        scopeKey: `${currentEmployeeId}:${isDesktop}`,
    });

    const noBlueprints = blueprints.length === 0;

    return {
        canWrite,
        writeLocked,
        currentEmployeeId,
        tab,
        setTab: handleSelectTab,
        handleSelectTimeline,
        handleCloseTimeline,
        handleTimelineUnavailable,
        tabsWithBadges,
        handleFabClick,
        noBlueprints,
        visibleProjects: projects,
        timelineDialogProjects,
        blueprintOptions,
        projects,
        setProjects,
        blueprints,
        hasFreshBlueprints,
        filters,
        pendingIds,
        slotOrder,
        getInitialProjectId,
        consumedInitialSlotsRef,
        timelinePosition,
        currentTimelineSlotIndex,
        currentTimelineState,
        timelineHandleRefs,
        handleSlotStateChange,
        workspaceState,
        workspaceHandleRef,
        handleWorkspaceStateChange,
    };
}
