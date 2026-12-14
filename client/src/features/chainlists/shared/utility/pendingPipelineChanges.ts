import { useMemo, useSyncExternalStore } from 'react';
import type {
    ChainlistBlueprintData,
    ChainlistStep,
    FormFieldConfig,
} from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistFormSetting, ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

import type { RowFormFieldInput } from 'features/chainlists/shared/series/Task.types';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';

export type PipelinePreview =
    | { kind: 'step'; blueprintId: string; id: string; step: ChainlistStep | null }
    | { kind: 'newBlueprint'; id: string; blueprint: ChainlistBlueprintData }
    | { kind: 'blueprint'; id: string; patch: Partial<ChainlistBlueprintData> | null }
    | { kind: 'project'; id: string; patch: Partial<ChainlistProjectData> | null; source?: ChainlistProjectData }
    | { kind: 'formSetting'; id: string; blueprintId: string; setting: ChainlistFormSetting }
    | { kind: 'newProject'; id: string; project: ChainlistProjectData }
    | { kind: 'newRepeat'; id: string; repeat: PipelineRepeatingData }
    | { kind: 'taskAction'; id: string }
    | {
          kind: 'formSubmission';
          id: string;
          projectId: string;
          blueprintId: string;
          createdAt: string;
          items: RowFormFieldInput[];
          form: FormFieldConfig[];
      };

class PipelinePreviewStore {
    private changes: { employeeId: string; previews: PipelinePreview[] }[] = [];
    private readonly listeners = new Set<() => void>();

    snapshot = () => this.changes;

    subscribe = (listener: () => void) => {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    };

    stage(employeeId: string | null | undefined, ...previews: PipelinePreview[]) {
        if (!employeeId) return () => {};
        const change = { employeeId, previews };
        this.changes = [...this.changes, change];
        this.publish();
        return () => {
            if (!this.changes.includes(change)) return;
            this.changes = this.changes.filter((entry) => entry !== change);
            this.publish();
        };
    }

    private publish() {
        this.listeners.forEach((listener) => listener());
    }
}

export const pipelinePreviewStore = new PipelinePreviewStore();

export function beginChainlistAction(employeeId: string | null | undefined, id: string) {
    const inProgress = pipelinePreviewStore
        .snapshot()
        .some((entry) => entry.employeeId === employeeId && entry.previews.some((item) => item.id === id));
    return inProgress ? null : pipelinePreviewStore.stage(employeeId, { kind: 'taskAction', id });
}

export function applyPipelinePreviews(
    confirmedBlueprints: ChainlistBlueprintData[],
    confirmedProjects: ChainlistProjectData[],
    previews: PipelinePreview[],
) {
    let blueprints = confirmedBlueprints;
    let projects = confirmedProjects;
    const pendingIds = new Set<string>();
    const editedLinkParents = new Set<string>();

    for (const preview of previews) {
        pendingIds.add(preview.id);
        switch (preview.kind) {
            case 'step': {
                const { blueprintId, id, step } = preview;
                blueprints = blueprints.map((blueprint) => {
                    if (blueprint.id !== blueprintId) return blueprint;
                    const previous = blueprint.steps.find((item) => item.id === id);
                    if (previous?.link_blueprint?.id !== step?.link_blueprint?.id) {
                        editedLinkParents.add(blueprintId);
                        pendingIds.add(blueprintId);
                    }
                    if (previous?.setting_independent_form !== step?.setting_independent_form) {
                        pendingIds.add(blueprintId);
                    }
                    const steps = blueprint.steps.filter((item) => item.id !== id);
                    if (step) steps.push(step);
                    return { ...blueprint, steps: steps.sort((a, b) => a.position - b.position) };
                });
                if (!step) pendingIds.add(blueprintId);
                break;
            }
            case 'newBlueprint':
                blueprints = [preview.blueprint, ...blueprints];
                editedLinkParents.add(preview.id);
                break;
            case 'blueprint': {
                const { id, patch } = preview;
                if (!patch) editedLinkParents.add(id);
                blueprints = patch
                    ? blueprints.map((blueprint) => (blueprint.id === id ? { ...blueprint, ...patch } : blueprint))
                    : blueprints.filter((blueprint) => blueprint.id !== id);
                break;
            }
            case 'project': {
                const { id, patch, source } = preview;
                if (!patch) projects = projects.filter((project) => project.id !== id);
                else if (projects.some((project) => project.id === id))
                    projects = projects.map((project) => (project.id === id ? { ...project, ...patch } : project));
                else if (source) projects = [...projects, { ...source, ...patch }];
                break;
            }
            case 'formSetting': {
                const { id, blueprintId, setting } = preview;
                projects = projects.map((project) =>
                    project.id === id
                        ? {
                              ...project,
                              ...(project.blueprint.id === blueprintId && {
                                  setting_internal_form_enabled: setting.setting_internal_form_enabled,
                                  setting_external_form_enabled: setting.setting_external_form_enabled,
                              }),
                              form_settings: { ...project.form_settings, [blueprintId]: setting },
                          }
                        : project,
                );
                break;
            }
            case 'newProject':
                projects = [preview.project, ...projects];
                break;
        }
    }

    if (editedLinkParents.size > 0) {
        const parentsByChild = new Map<string, ChainlistBlueprintData['parents']>();
        for (const blueprint of blueprints) {
            if (!editedLinkParents.has(blueprint.id)) continue;
            for (const childId of new Set(blueprint.steps.flatMap((step) => step.link_blueprint?.id ?? []))) {
                const parents = parentsByChild.get(childId) ?? [];
                parentsByChild.set(childId, [...parents, { id: blueprint.id, name: blueprint.name }]);
            }
        }
        blueprints = blueprints.map((blueprint) => {
            const updatedParents = parentsByChild.get(blueprint.id);
            const hasEditedParent = blueprint.parents.some((parent) => editedLinkParents.has(parent.id));
            if (!updatedParents && !hasEditedParent) return blueprint;
            pendingIds.add(blueprint.id);
            const parents = blueprint.parents.filter((parent) => !editedLinkParents.has(parent.id));
            return { ...blueprint, parents: [...parents, ...(updatedParents ?? [])] };
        });
    }

    const blueprintNames = new Map(blueprints.map((blueprint) => [blueprint.id, blueprint.name]));
    if (
        projects.some(
            (project) =>
                blueprintNames.has(project.blueprint.id) &&
                blueprintNames.get(project.blueprint.id) !== project.blueprint.name,
        )
    ) {
        projects = projects.map((project) => {
            const name = blueprintNames.get(project.blueprint.id);
            return name === undefined || name === project.blueprint.name
                ? project
                : { ...project, blueprint: { ...project.blueprint, name } };
        });
    }

    return { blueprints, projects, pendingIds };
}

export function usePipelinePreviews(
    confirmedBlueprints: ChainlistBlueprintData[],
    confirmedProjects: ChainlistProjectData[],
    employeeId: string | null,
) {
    const pending = useSyncExternalStore(pipelinePreviewStore.subscribe, pipelinePreviewStore.snapshot);
    return useMemo(
        () =>
            applyPipelinePreviews(
                confirmedBlueprints,
                confirmedProjects,
                pending.filter((entry) => entry.employeeId === employeeId).flatMap((entry) => entry.previews),
            ),
        [confirmedBlueprints, confirmedProjects, employeeId, pending],
    );
}

export function useFormPipelinePreview(
    employeeId: string | undefined,
    projectId: string,
    blueprintId: string | undefined,
) {
    const pending = useSyncExternalStore(pipelinePreviewStore.subscribe, pipelinePreviewStore.snapshot);
    return useMemo(() => {
        const previews = pending.filter((entry) => entry.employeeId === employeeId).flatMap((entry) => entry.previews);
        const blueprintEdit = previews.findLast(
            (item): item is Extract<PipelinePreview, { kind: 'blueprint' }> =>
                item.kind === 'blueprint' && item.id === blueprintId && (item.patch === null || !!item.patch.form),
        );
        const settingEdit = previews.findLast(
            (item): item is Extract<PipelinePreview, { kind: 'formSetting' }> =>
                item.kind === 'formSetting' && item.id === projectId && item.blueprintId === blueprintId,
        );
        const removed =
            blueprintEdit?.patch === null ||
            previews.some((item) => item.kind === 'project' && item.id === projectId && item.patch === null);
        const pendingSubmission = previews.some(
            (item) => item.kind === 'taskAction' && item.id === `${projectId}:${blueprintId}`,
        );
        return { form: blueprintEdit?.patch?.form, setting: settingEdit?.setting, removed, pendingSubmission };
    }, [pending, employeeId, projectId, blueprintId]);
}

export function usePipelineRepeatPreviews(employeeId: string | null) {
    const changes = useSyncExternalStore(pipelinePreviewStore.subscribe, pipelinePreviewStore.snapshot);
    return useMemo(
        () =>
            changes.flatMap(({ employeeId: owner, previews }) =>
                owner === employeeId
                    ? previews.flatMap((entry) => (entry.kind === 'newRepeat' ? [entry.repeat] : []))
                    : [],
            ),
        [changes, employeeId],
    );
}

export function useFormSubmissionPreviews(employeeId: string | null) {
    const changes = useSyncExternalStore(pipelinePreviewStore.subscribe, pipelinePreviewStore.snapshot);
    return useMemo(
        () =>
            changes.flatMap(({ employeeId: owner, previews }) =>
                owner === employeeId ? previews.filter((entry) => entry.kind === 'formSubmission') : [],
            ),
        [changes, employeeId],
    );
}
