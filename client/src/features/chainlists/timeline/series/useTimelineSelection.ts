import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { getCurrentTimelineTab } from './TimelineView.cache';
import { getReachableBlueprints } from 'features/chainlists/timeline/utility/blueprintReachability';
import type {
    ChainlistBlueprintData,
    ChainlistStep,
    FormFieldSchema,
} from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

const EMPTY_STEPS: ChainlistStep[] = [];
const EMPTY_FORM_SCHEMA: FormFieldSchema[] = [];
const EMPTY_BLUEPRINTS: ChainlistBlueprintData[] = [];

const isDoerOfBlueprint = (blueprint: ChainlistBlueprintData, employeeId: string | null) =>
    !!employeeId && blueprint.steps.some((s) => (s.doer_ids ?? []).includes(employeeId));

export function useTimelineSelection({
    initialProjectId,
    projects,
    blueprints,
    canWrite,
    currentEmployeeId,
}: {
    initialProjectId: string | null;
    projects: ChainlistProjectData[];
    blueprints: ChainlistBlueprintData[];
    canWrite: boolean;
    currentEmployeeId: string | null;
}) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [selectedProjectId, setSelectedProjectId] = useState<string | null>(initialProjectId);
    const [selectedBlueprintId, setSelectedBlueprintId] = useState<string | null>(null);
    const resolvedProjectIdRef = useRef<string | null>(null);
    const selectedProjectIdRef = useRef(selectedProjectId);
    useEffect(() => {
        selectedProjectIdRef.current = selectedProjectId;
    }, [selectedProjectId]);

    const getVisibleBlueprints = useCallback(
        (primaryBlueprintId: string) => {
            const reachable = getReachableBlueprints(blueprints, primaryBlueprintId);
            const isFamilyDoer = reachable.some((b) => isDoerOfBlueprint(b, currentEmployeeId));
            return canWrite || isFamilyDoer ? reachable : [];
        },
        [blueprints, currentEmployeeId, canWrite],
    );

    useEffect(() => {
        if (!selectedProjectId) {
            resolvedProjectIdRef.current = null;
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setSelectedBlueprintId(null);
            return;
        }

        const project = projects.find((p) => p.id === selectedProjectId);
        if (!project) {
            if (projects.length > 0) setSelectedProjectId(null);
            return;
        }

        const visible = getVisibleBlueprints(project.blueprint.id);

        if (
            resolvedProjectIdRef.current === selectedProjectId &&
            selectedBlueprintId &&
            visible.some((b) => b.id === selectedBlueprintId)
        ) {
            return;
        }

        resolvedProjectIdRef.current = selectedProjectId;
        if (!currentEmployeeId) {
            setSelectedBlueprintId(visible[0]?.id ?? null);
            return;
        }
        let cancelled = false;
        getCurrentTimelineTab(currentEmployeeId, selectedProjectId).then((storedBlueprintId) => {
            if (cancelled) return;
            const restored =
                storedBlueprintId && visible.some((b) => b.id === storedBlueprintId) ? storedBlueprintId : null;
            setSelectedBlueprintId(restored ?? visible[0]?.id ?? null);
        });
        return () => {
            cancelled = true;
        };
    }, [
        selectedProjectId,
        projects,
        blueprints,
        selectedBlueprintId,
        canWrite,
        currentEmployeeId,
        getVisibleBlueprints,
    ]);

    const openDialog = () => setDialogOpen(true);
    const closeDialog = () => setDialogOpen(false);

    const selectTimeline = useCallback((projectId: string) => {
        setSelectedProjectId(projectId);
        setDialogOpen(false);
    }, []);

    const clearSelectedProject = () => setSelectedProjectId(null);

    const selectBlueprintTab = useCallback((blueprintId: string) => {
        setSelectedBlueprintId(blueprintId);
    }, []);

    const selectedProject = projects.find((p) => p.id === selectedProjectId) ?? null;

    const connectedBlueprints = useMemo(
        () => (selectedProject ? getVisibleBlueprints(selectedProject.blueprint.id) : EMPTY_BLUEPRINTS),
        [selectedProject, getVisibleBlueprints],
    );

    const steps: ChainlistStep[] = useMemo(
        () =>
            selectedBlueprintId
                ? (blueprints.find((b) => b.id === selectedBlueprintId)?.steps ?? EMPTY_STEPS)
                : EMPTY_STEPS,
        [selectedBlueprintId, blueprints],
    );

    const formSchema: FormFieldSchema[] = useMemo(
        () =>
            selectedBlueprintId
                ? (blueprints.find((b) => b.id === selectedBlueprintId)?.form_schema ?? EMPTY_FORM_SCHEMA)
                : EMPTY_FORM_SCHEMA,
        [selectedBlueprintId, blueprints],
    );

    return {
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
        getVisibleBlueprints,
        steps,
        formSchema,
    };
}
