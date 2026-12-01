import { describe, expect, it } from 'vitest';
import { applyPipelinePreviews, pipelinePreviewStore } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import type { ChainlistBlueprintData, ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

const ordinaryStep = {
    id: 'step-1',
    position: 0,
    name: 'Review request',
    type: 'STEP',
    setting_remarks: false,
    setting_file_upload: 'DISABLED',
    doer_ids: ['first-doer'],
} as ChainlistStep;

const linkStep = {
    id: 'link-1',
    position: 1,
    name: 'Send request',
    type: 'LINK',
    link_blueprint: { id: 'child', name: 'Child' },
} as ChainlistStep;

function blueprint(id: string, name: string, steps: ChainlistStep[] = []): ChainlistBlueprintData {
    return {
        id,
        name,
        steps,
        description: '',
        form: [],
        created_at: '',
        updated_at: '',
        has_projects: false,
        parents: [],
        setting_independent_form: true,
    };
}

const root = blueprint('root', 'Root', [ordinaryStep, linkStep]);
const child = { ...blueprint('child', 'Child'), parents: [{ id: 'root', name: 'Root' }] };
const project: ChainlistProjectData = {
    id: 'project-1',
    name: 'Original project',
    blueprint: { id: 'root', name: 'Root' },
    start_number: null,
    setting_internal_form_enabled: false,
    setting_external_form_enabled: false,
    form_settings: {},
    created_at: '',
    updated_at: '',
};

describe('Pipeline previews in Chainlists', () => {
    it('uses full pending step settings over refreshed data and keeps the step locked until settled', () => {
        const editedStep: ChainlistStep = {
            ...ordinaryStep,
            name: 'Approve purchase',
            color: '#bf0000',
            doer_ids: ['second-doer'],
            setting_remarks: true,
            setting_file_upload: 'OPTIONAL',
        };
        const finish = pipelinePreviewStore.stage('editor', {
            kind: 'step',
            id: ordinaryStep.id,
            blueprintId: root.id,
            step: editedStep,
        });
        try {
            const snapshot = pipelinePreviewStore.snapshot();
            const previewFor = (employeeId: string) =>
                applyPipelinePreviews(
                    [{ ...root }, child],
                    [project],
                    snapshot.filter((entry) => entry.employeeId === employeeId).flatMap((entry) => entry.previews),
                );
            expect(previewFor('editor').blueprints[0]?.steps[0]).toEqual(editedStep);
            expect(previewFor('editor').pendingIds.has(editedStep.id)).toBe(true);
            expect(previewFor('other').blueprints[0]?.steps[0]).toEqual(ordinaryStep);
        } finally {
            finish();
        }
        expect(pipelinePreviewStore.snapshot()).toHaveLength(0);
    });

    it('previews a new step, removal, and a link target change without mutating the confirmed topology', () => {
        const newStep = { ...ordinaryStep, id: 'temp_step_new', position: 2 };
        const target = blueprint('replacement', 'Replacement');
        const preview = applyPipelinePreviews(
            [root, child, target],
            [project],
            [
                { kind: 'step', blueprintId: root.id, id: ordinaryStep.id, step: null },
                {
                    kind: 'step',
                    blueprintId: root.id,
                    id: linkStep.id,
                    step: {
                        ...linkStep,
                        link_blueprint: { id: target.id, name: target.name },
                        setting_independent_form: true,
                    },
                },
                { kind: 'step', blueprintId: root.id, id: newStep.id, step: newStep },
            ],
        );
        expect(preview.blueprints[0]?.steps.map((step) => step.id)).toEqual([linkStep.id, newStep.id]);
        expect(preview.blueprints[1]?.parents).toEqual([]);
        expect(preview.blueprints[2]?.parents).toEqual([{ id: root.id, name: root.name }]);
        expect(preview.pendingIds.has(newStep.id)).toBe(true);
        expect(root.steps).toEqual([ordinaryStep, linkStep]);
        expect(child.parents).toHaveLength(1);
    });

    it('updates project and blueprint names together and hides a pending project removal', () => {
        const created = { ...project, id: 'temp_project_new', name: 'New project' };
        const renamed = applyPipelinePreviews(
            [root],
            [project],
            [
                { kind: 'blueprint', id: root.id, patch: { name: 'Purchasing' } },
                { kind: 'project', id: project.id, patch: { name: 'Depot' } },
                { kind: 'newProject', id: created.id, project: created },
            ],
        );
        expect(renamed.projects.map(({ id, name, blueprint }) => [id, name, blueprint.name])).toEqual([
            [created.id, 'New project', 'Purchasing'],
            [project.id, 'Depot', 'Purchasing'],
        ]);
        expect(renamed.pendingIds.has(created.id)).toBe(true);

        const removed = applyPipelinePreviews([root], [project], [{ kind: 'project', id: project.id, patch: null }]);
        expect(removed.projects).toEqual([]);
        expect(removed.pendingIds.has(project.id)).toBe(true);
        expect(applyPipelinePreviews([root], [project], []).projects).toEqual([project]);
    });
});
