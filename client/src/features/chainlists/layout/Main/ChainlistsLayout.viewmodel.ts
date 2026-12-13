import type { SocketChainlistBlueprint } from 'services/socketClient';
import { useState, useEffect, useMemo, useRef, useCallback, startTransition } from 'react';
import { useIsCompactScreen, useIsDesktop } from 'hooks/useResponsive';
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
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useToastContext } from 'providers/ToastProvider';
import { useNavigationContext } from 'routes/NavigationContext';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';
import type { TimelineSlotHandle, TimelineSlotState } from 'features/chainlists/timeline/series/TimelineView.types';
import { countActionablePoints } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { WorkspaceSlotHandle, WorkspaceSlotState } from 'features/chainlists/workspace/series/WorkspaceView.types';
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
    projectExcludesEmployee,
    MAX_TIMELINE_TABS,
    WORKSPACE_TAB,
    WORKSPACE_TAB_ID,
    FORMS_TAB_ID,
    isTimelineTabId,
    ALL_TAB_IDS,
    timelineTabId,
    timelinePositionFromTabId,
    removeTimelineSlots,
    timelineSlotsWithPicker,
} from './ChainlistsLayout.model';
import { failureMessage } from 'services/apiClient';
import { previewFormCards } from 'features/chainlists/forms/series/FormsView.model';
import { useFormsViewModel } from 'features/chainlists/forms/series/FormsView.viewmodel';
import { useTimelineNavigation } from './useTimelineNavigation';

export function useChainlistsLayoutViewModel() {
    const { enqueue } = useToastContext();
    const appBar = useAppBar('CHAINLISTS');
    const { query, filters, register, setHintText, setEnabled, onSearch } = appBar.search;
    const { page, params } = useNavigationContext();
    const { canWrite, writeLocked } = useModuleMode('CHAINLISTS');
    const hasWriteAccess = useHasWriteAccess('CHAINLISTS');
    const { user } = useAuthContext();
    const { getEmployeeById } = useEmployeeContext();
    const currentEmployeeId = user?.id ?? null;
    const isDesktop = useIsDesktop();
    const isPhone = useIsCompactScreen();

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

    const [initialProjects] = useState(() =>
        currentEmployeeId ? restoreChainlistSlots(currentEmployeeId, MAX_TIMELINE_TABS) : [],
    );
    const initialProjectIdsRef = useRef<Record<number, string>>({ ...initialProjects });
    const [slotOrder, setSlotOrder] = useState<number[]>(() => {
        const selected = initialProjects.map((_, index) => index);
        return timelineSlotsWithPicker(selected, new Set(selected), MAX_TIMELINE_TABS);
    });
    const consumedInitialSlotsRef = useRef<Set<number>>(new Set());
    useEffect(() => {
        keepChainlistSlots(false);
        return () => keepChainlistSlots(true);
    }, []);
    const getInitialProjectId = (slotIndex: number): string | null =>
        consumedInitialSlotsRef.current.has(slotIndex) ? null : (initialProjectIdsRef.current[slotIndex] ?? null);

    const isTimelineTab = isTimelineTabId(tab);
    const formsShowing = tab === FORMS_TAB_ID && isPhone;
    const forms = useFormsViewModel(formsShowing && page === 'CHAINLISTS', filters.order);
    const { resetSearch: resetFormsSearch } = forms;

    useEffect(() => {
        if (tab === FORMS_TAB_ID && !isPhone) setTab(WORKSPACE_TAB_ID);
        else if (isTimelineTab && (!isDesktop || slotOrder.length === 0)) setTab(WORKSPACE_TAB_ID);
        else if (isTimelineTab && timelinePositionFromTabId(tab) >= slotOrder.length) {
            setTab(timelineTabId(slotOrder.length - 1));
        }
    }, [isDesktop, isPhone, isTimelineTab, tab, slotOrder.length, setTab]);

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

    const storedTimelinePosition = Math.min(isTimelineTab ? timelinePositionFromTabId(tab) : -1, slotOrder.length - 1);
    const availableProjects = useMemo(
        () =>
            projects.filter((project) => {
                if (projectExcludesEmployee(project, currentEmployeeId)) return false;
                if (!pendingIds.has(project.id)) return true;
                return canSeeProject(project, blueprints, currentEmployeeId, hasWriteAccess);
            }),
        [projects, currentEmployeeId, pendingIds, blueprints, hasWriteAccess],
    );
    const availableProjectIds = useMemo(() => new Set(availableProjects.map(({ id }) => id)), [availableProjects]);
    const hiddenSlots = new Set(
        slotOrder.filter((index) => {
            const id = slotStates[index]?.selectedProjectId;
            return !!id && pendingIds.has(id) && !availableProjectIds.has(id);
        }),
    );
    const { slotOrder: visibleSlots, position: timelinePosition } = removeTimelineSlots(
        slotOrder,
        hiddenSlots,
        storedTimelinePosition,
    );
    const visibleTab =
        isTimelineTab && timelinePosition < 0
            ? WORKSPACE_TAB_ID
            : isTimelineTab
              ? timelineTabId(timelinePosition)
              : tab;
    const currentTimelineSlotIndex = visibleSlots[timelinePosition];
    const currentTimelineState =
        currentTimelineSlotIndex !== undefined ? slotStates[currentTimelineSlotIndex] : undefined;

    const slotOrderRef = useRef(slotOrder);
    slotOrderRef.current = slotOrder;
    const slotStatesRef = useRef(slotStates);
    slotStatesRef.current = slotStates;
    const timelinePositionRef = useRef(storedTimelinePosition);
    timelinePositionRef.current = storedTimelinePosition;

    const timelineDialogProjects = useMemo(() => {
        const otherProjectIds = new Set(
            slotOrder
                .filter((index) => index !== currentTimelineSlotIndex)
                .map((index) => slotStates[index]?.selectedProjectId),
        );
        return availableProjects.filter(({ id }) => !otherProjectIds.has(id));
    }, [slotOrder, slotStates, currentTimelineSlotIndex, availableProjects]);

    const closeSlots = useCallback(
        (indexes: number[]) => {
            const currentOrder = slotOrderRef.current;
            const closing = currentOrder.filter((index) => indexes.includes(index));
            if (closing.length === 0) return;
            const owner = ownerIdRef.current;
            for (const index of closing) {
                const projectId =
                    slotStatesRef.current[index]?.selectedProjectId ?? initialProjectIdsRef.current[index];
                if (owner && projectId) forgetChainlistProject(owner, projectId);
                delete initialProjectIdsRef.current[index];
            }
            const current = timelinePositionRef.current;
            const { slotOrder: remaining, position } = removeTimelineSlots(currentOrder, new Set(closing), current);
            slotOrderRef.current = remaining;
            timelinePositionRef.current = position;
            setSlotStates((prev) => {
                const next = { ...prev };
                for (const index of closing) delete next[index];
                return next;
            });
            setSlotOrder(remaining);
            if (position !== current) {
                const next = position < 0 ? WORKSPACE_TAB_ID : timelineTabId(position);
                setTabState(next);
                scoped.set(ScopedKey.tab.chainlist, next);
            }
        },
        [scoped],
    );

    const handleCloseTimeline = () => {
        if (currentTimelineSlotIndex !== undefined) closeSlots([currentTimelineSlotIndex]);
    };

    useEffect(() => {
        if (isDesktop) return;
        closeSlots(slotOrderRef.current);
    }, [isDesktop, closeSlots]);

    useEffect(() => {
        if (!hasFreshProjectsRef.current) return;
        const confirmedIds = new Set(confirmedProjects.map(({ id }) => id));
        const unavailable = slotOrder.filter((index) => {
            const state = slotStates[index];
            const projectId = state ? state.selectedProjectId : initialProjectIdsRef.current[index];
            return !!projectId && !confirmedIds.has(projectId) && !pendingIds.has(projectId);
        });
        closeSlots(unavailable);
    }, [confirmedProjects, slotOrder, slotStates, pendingIds, closeSlots]);

    useEffect(() => {
        if (!isDesktop || slotOrderRef.current !== slotOrder) return;
        const activePosition = timelinePositionRef.current;
        const activeSlot = slotOrder[activePosition];
        const selectedSlots = new Set(
            slotOrder.filter((index) => {
                const state = slotStates[index];
                return state ? !!state.selectedProjectId : !!initialProjectIdsRef.current[index];
            }),
        );
        const next = timelineSlotsWithPicker(slotOrder, selectedSlots, MAX_TIMELINE_TABS, activeSlot);
        if (next.length === slotOrder.length && next.every((slot, position) => slot === slotOrder[position])) return;
        const extras = slotOrder.filter((slot) => !next.includes(slot));
        if (extras.length) {
            for (const slot of extras) delete initialProjectIdsRef.current[slot];
            setSlotStates((prev) => {
                const remaining = { ...prev };
                for (const slot of extras) delete remaining[slot];
                return remaining;
            });
        }
        setSlotOrder(next);
        if (activeSlot !== undefined) {
            const position = next.indexOf(activeSlot);
            if (position !== activePosition) {
                const nextTab = position < 0 ? WORKSPACE_TAB_ID : timelineTabId(position);
                setTabState(nextTab);
                scoped.set(ScopedKey.tab.chainlist, nextTab);
            }
        }
    }, [isDesktop, slotOrder, slotStates, scoped]);

    const tabs = useMemo(
        () => buildTabs(visibleSlots.length, isDesktop, isPhone),
        [visibleSlots.length, isDesktop, isPhone],
    );

    const tabsWithBadges = useMemo(
        () =>
            tabs.map((t) => {
                if (t.id === WORKSPACE_TAB_ID) return { ...t, badge: workspaceState?.tasks.length ?? 0 };
                if (t.id === FORMS_TAB_ID || ('disabled' in t && t.disabled)) return t;
                const position = timelinePositionFromTabId(t.id);
                const slotIndex = visibleSlots[position];
                const slotState = slotIndex !== undefined ? slotStates[slotIndex] : undefined;
                const badge = slotState?.selectedProject
                    ? countActionablePoints(slotState.rows, slotState.steps, currentEmployeeId)
                    : 0;
                return { ...t, badge };
            }),
        [tabs, visibleSlots, slotStates, currentEmployeeId, workspaceState],
    );

    const timelineShowing = isTimelineTab && !!currentTimelineState?.selectedProject;
    const workspaceShowing = tab === WORKSPACE_TAB_ID;
    const activeShowing = visibleTab === WORKSPACE_TAB_ID || timelineShowing || workspaceShowing || formsShowing;
    const hintForTab = tabs.find((t) => t.id === visibleTab)?.hint ?? WORKSPACE_TAB.hint;
    const searchEnabledForTab = activeShowing;

    if (page === 'CHAINLISTS') {
        register({
            searchEnabled: searchEnabledForTab,
            orderToggle: searchEnabledForTab,
            hint: hintForTab,
        });
    }

    useEffect(() => {
        if (page !== 'CHAINLISTS') return;
        setEnabled(searchEnabledForTab);
        setHintText(hintForTab);
    }, [searchEnabledForTab, hintForTab, tab, page, setEnabled, setHintText]);

    onSearch((q, f) => {
        if (isTimelineTabId(visibleTab)) {
            if (currentTimelineSlotIndex !== undefined) {
                timelineHandleRefs.current[currentTimelineSlotIndex]?.searchRows(q.trim(), f.order);
            }
        } else if (formsShowing) {
            forms.search(q);
        } else {
            workspaceHandleRef.current?.searchTasks(q.trim(), f.order);
        }
    });

    useEffect(() => {
        if (query.trim()) return;
        timelineHandleRefs.current.forEach((handle) => handle?.searchRows('', filters.order));
        workspaceHandleRef.current?.searchTasks('', filters.order);
        resetFormsSearch();
    }, [query, filters.order, resetFormsSearch]);

    const reconnectTick = useSocketReconnectTick();
    useEffect(() => {
        fetchedRef.current = false;
    }, [reconnectTick, currentEmployeeId, hasWriteAccess]);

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
    }, [page, enqueue, reconnectTick, currentEmployeeId, hasWriteAccess]);

    const removeProjectAndSlot = (id: string, slotIndex?: number) => {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        if (ownerIdRef.current) {
            void removeCachedProject(ownerIdRef.current, id);
            void removeCachedTimeline(ownerIdRef.current, id);
            forgetChainlistProject(ownerIdRef.current, id);
        }

        const indexes = slotOrderRef.current.filter((index) => {
            const state = slotStatesRef.current[index];
            const selectedId = state ? state.selectedProjectId : initialProjectIdsRef.current[index];
            return selectedId === id || (index === slotIndex && !selectedId);
        });
        closeSlots(indexes);
    };

    const handleTimelineUnavailable = (slotIndex: number, id: string) => removeProjectAndSlot(id, slotIndex);

    const applyBlueprintUpdate = (blueprint: SocketChainlistBlueprint) => {
        optionsRevision.current++;
        setBlueprints((prev) => prev.map((b) => (b.id === blueprint.id ? blueprint : b)));
        if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, blueprint);
    };

    useSocketEvents(
        {
            'pipelines:blueprint:create': ({ blueprint }) => {
                optionsRevision.current++;
                if (!fetchedRef.current) return;
                setBlueprints((prev) => (prev.some((b) => b.id === blueprint.id) ? prev : [blueprint, ...prev]));
                if (ownerIdRef.current) void cacheBlueprint(ownerIdRef.current, blueprint);
            },

            'pipelines:blueprint:modify': ({ blueprint }) => applyBlueprintUpdate(blueprint),
            'forms:change': (change) => {
                if (change.kind === 'schema') applyBlueprintUpdate(change.blueprint);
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
                if (projectExcludesEmployee(project, ownerIdRef.current)) {
                    removeProjectAndSlot(project.id);
                    return;
                }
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
                serial_number_limit,
                date_limit,
            }) => {
                setProjects((prev) =>
                    prev.map((p) => {
                        if (p.id !== project_id) return p;
                        const updatedProject = {
                            ...p,
                            ...(blueprint_id === p.blueprint.id && {
                                setting_internal_form_enabled,
                                setting_external_form_enabled,
                            }),
                            form_settings: {
                                ...p.form_settings,
                                [blueprint_id]: {
                                    setting_internal_form_enabled,
                                    setting_external_form_enabled,
                                    setting_password_protect_form: setting_password_protect_form ?? null,
                                    serial_number_limit: serial_number_limit ?? null,
                                    date_limit: date_limit ?? null,
                                },
                            },
                        };
                        if (ownerIdRef.current) void cacheProject(ownerIdRef.current, updatedProject);
                        return updatedProject;
                    }),
                );
            },

            'pipelines:project:remove': ({ id }) => {
                optionsRevision.current++;
                removeProjectAndSlot(id);
            },

            'chainlists:project:access:granted': ({ project }) => {
                optionsRevision.current++;
                setProjects((prev) => (prev.some((p) => p.id === project.id) ? prev : [project, ...prev]));
                if (ownerIdRef.current) void cacheProject(ownerIdRef.current, project);
            },

            'chainlists:project:access:revoked': ({ id }) => {
                optionsRevision.current++;
                removeProjectAndSlot(id);
            },
        },
        [],
    );

    const handleFabClick = () => {
        if (currentTimelineSlotIndex !== undefined) timelineHandleRefs.current[currentTimelineSlotIndex]?.openDialog();
    };

    const setVisibleTab = useCallback(
        (next: string) => {
            if (!isTimelineTabId(next)) return setTab(next);
            const slot = visibleSlots[timelinePositionFromTabId(next)];
            if (slot !== undefined) setTab(timelineTabId(slotOrder.indexOf(slot)));
        },
        [setTab, slotOrder, visibleSlots],
    );

    const { handleSelectTab, handleSelectTimeline } = useTimelineNavigation({
        setTab: setVisibleTab,
        slotOrder: visibleSlots,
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

    return {
        canWrite,
        writeLocked,
        currentEmployeeId,
        forms: {
            ...forms,
            items: previewFormCards(
                forms.items,
                availableProjects,
                confirmedProjects,
                blueprints,
                pendingIds,
                currentEmployeeId,
                hasWriteAccess,
                filters.order,
                forms.query,
                getEmployeeById,
            ),
        },
        formsShowing,
        tab: visibleTab,
        setTab: handleSelectTab,
        handleSelectTimeline,
        handleCloseTimeline,
        handleTimelineUnavailable,
        tabsWithBadges,
        handleFabClick,
        noBlueprints: blueprints.length === 0,
        visibleProjects: availableProjects,
        timelineDialogProjects,
        projects,
        blueprints,
        hasFreshBlueprints,
        filters,
        pendingIds,
        slotOrder,
        getInitialProjectId,
        consumedInitialSlotsRef,
        hiddenSlots,
        currentTimelineSlotIndex,
        currentTimelineState,
        timelineHandleRefs,
        handleSlotStateChange,
        workspaceState,
        workspaceHandleRef,
        handleWorkspaceStateChange,
    };
}
