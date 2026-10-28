import { useCallback, useEffect, useState } from 'react';
import { useAuthContext } from 'providers/AuthProvider';
import { getRememberedExpanded, rememberExpanded } from 'utils/expandedMemory';
import { getCachedBlueprintExpanded, setCachedBlueprintExpanded } from './Blueprint.cache';

const SCOPE = 'blueprint';

export function useBlueprintExpanded(blueprintId: string) {
    const { user } = useAuthContext();
    const employeeId = user?.id ?? null;
    const [loaded, setLoaded] = useState<boolean | undefined>(undefined);
    const expanded =
        loaded ?? (employeeId ? getRememberedExpanded(employeeId, SCOPE, blueprintId) : undefined) ?? false;

    useEffect(() => {
        if (!employeeId || getRememberedExpanded(employeeId, SCOPE, blueprintId) !== undefined) return;
        let cancelled = false;
        getCachedBlueprintExpanded(employeeId, blueprintId).then((value) => {
            rememberExpanded(employeeId, SCOPE, blueprintId, value);
            if (!cancelled) setLoaded(value);
        });
        return () => {
            cancelled = true;
        };
    }, [employeeId, blueprintId]);

    const setExpanded = (next: boolean) => {
        setLoaded(next);
        if (employeeId) {
            rememberExpanded(employeeId, SCOPE, blueprintId, next);
            void setCachedBlueprintExpanded(employeeId, blueprintId, next);
        }
    };

    return { expanded, setExpanded };
}

export function carryBlueprintExpanded(ownerId: string, tempId: string, blueprintId: string) {
    const expanded = getRememberedExpanded(ownerId, SCOPE, tempId);
    if (expanded === undefined) return;
    rememberExpanded(ownerId, SCOPE, blueprintId, expanded);
    void setCachedBlueprintExpanded(ownerId, blueprintId, expanded);
}

export function useBlueprintItemViewModel(
    blueprintId: string,
    onSwapSteps: (blueprintId: string, stepAId: string, stepBId: string) => void,
    onMoveSteps: (blueprintId: string, stepAId: string, stepBId: string) => void,
    pendingIds: Set<string> | undefined,
    reorderModeArmed: boolean,
) {
    const [draggingStepId, setDraggingStepId] = useState<string | null>(null);
    const [dragOverStepId, setDragOverStepId] = useState<string | null>(null);

    const insertMode = dragOverStepId !== null && reorderModeArmed;

    const handleStepDragStart = useCallback(
        (stepId: string) => {
            if (pendingIds?.has(stepId)) return;
            setDraggingStepId(stepId);
        },
        [pendingIds],
    );

    const handleStepDragOver = useCallback(
        (stepId: string) => {
            if (draggingStepId && draggingStepId !== stepId && !pendingIds?.has(stepId)) setDragOverStepId(stepId);
        },
        [draggingStepId, pendingIds],
    );

    const handleStepDragLeave = useCallback((stepId: string) => {
        setDragOverStepId((prev) => (prev === stepId ? null : prev));
    }, []);

    const handleStepDrop = useCallback(
        (stepId: string) => {
            if (draggingStepId && draggingStepId !== stepId && !pendingIds?.has(stepId)) {
                (reorderModeArmed ? onMoveSteps : onSwapSteps)(blueprintId, draggingStepId, stepId);
            }
            setDraggingStepId(null);
            setDragOverStepId(null);
        },
        [draggingStepId, pendingIds, reorderModeArmed, onMoveSteps, onSwapSteps, blueprintId],
    );

    const handleStepDragEnd = useCallback(() => {
        setDraggingStepId(null);
        setDragOverStepId(null);
    }, []);

    return {
        draggingStepId,
        dragOverStepId,
        insertMode,
        handleStepDragStart,
        handleStepDragOver,
        handleStepDragLeave,
        handleStepDrop,
        handleStepDragEnd,
    };
}
