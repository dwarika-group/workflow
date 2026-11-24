import { useMemo, useSyncExternalStore } from 'react';
import type { ChainlistBlueprintData, ChainlistStep } from '../series/BlueprintItem.types';

interface TimelineStepChange {
    employeeId: string;
    blueprintId: string;
    stepId: string;
    step: ChainlistStep | null;
}

let changes: TimelineStepChange[] = [];
const listeners = new Set<() => void>();
const snapshot = () => changes;
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
};

export function stageTimelineStep(employeeId: string, blueprintId: string, stepId: string, step: ChainlistStep | null) {
    const change = { employeeId, blueprintId, stepId, step };
    changes = [...changes, change];
    listeners.forEach((listener) => listener());
    return () => {
        changes = changes.filter((entry) => entry !== change);
        listeners.forEach((listener) => listener());
    };
}

export function useTimelineBlueprints(confirmed: ChainlistBlueprintData[], employeeId: string | null) {
    const pending = useSyncExternalStore(subscribe, snapshot);
    return useMemo(() => {
        const ownChanges = pending.filter((entry) => entry.employeeId === employeeId);
        if (ownChanges.length === 0) return confirmed;
        return confirmed.map((blueprint) => {
            const edits = ownChanges.filter((entry) => entry.blueprintId === blueprint.id);
            if (edits.length === 0) return blueprint;
            const steps = blueprint.steps.filter((step) => !edits.some((entry) => entry.stepId === step.id));
            for (const { step } of edits) if (step) steps.push(step);
            return { ...blueprint, steps: steps.sort((a, b) => a.position - b.position) };
        });
    }, [confirmed, employeeId, pending]);
}
