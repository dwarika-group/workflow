import { describe, expect, it } from 'vitest';
import { applyPipelinePreviews } from 'features/chainlists/shared/utility/pendingPipelineChanges';
import { canSeeProject, removeTimelineSlots } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import { previewFormCards } from 'features/chainlists/forms/series/FormsView.model';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

const stamp = '2026-12-13T00:00:00.000Z';
const project: ChainlistProjectData = {
    id: 'project',
    name: 'Project',
    blueprint: { id: 'root', name: 'Blueprint' },
    doer_mode: 'EVERYONE',
    doer_list: [],
    start_number: null,
    form_settings: {},
    setting_internal_form_enabled: true,
    setting_external_form_enabled: false,
    created_at: stamp,
    updated_at: stamp,
};
const blueprint = {
    ...project.blueprint,
    steps: [{ id: 'step', type: 'STEP', doer_ids: ['employee'] }],
} as ChainlistBlueprintData;
const form = {
    id: 'project:root',
    project_id: project.id,
    name: project.name,
    blueprint: project.blueprint,
    doer_ids: ['employee'],
    setting_internal_form_enabled: true,
    created_at: stamp,
    updated_at: stamp,
};

describe('project access previews', () => {
    it.each(['BLACKLIST', 'WHITELIST'] as const)('restores a project and its form when undoing %s', (mode) => {
        const preview = applyPipelinePreviews(
            [blueprint],
            [project],
            [
                {
                    kind: 'project',
                    id: project.id,
                    patch: { doer_mode: mode, doer_list: mode === 'BLACKLIST' ? ['employee'] : ['someone-else'] },
                },
            ],
        );
        const allowed = preview.projects.filter((item) => canSeeProject(item, [blueprint], 'employee', true));
        expect(allowed).toEqual([]);
        expect(
            previewFormCards(
                [form],
                allowed,
                [project],
                [blueprint],
                preview.pendingIds,
                'employee',
                true,
                'NEWEST',
                'project',
                () => undefined,
            ),
        ).toEqual([]);

        const slots = [0, 1, 2];
        expect(removeTimelineSlots(slots, new Set([1]), 1)).toEqual({ slotOrder: [0, 2], position: 0 });
        expect(removeTimelineSlots(slots, new Set(), 1)).toEqual({ slotOrder: [0, 1, 2], position: 1 });
        const restored = applyPipelinePreviews([blueprint], [project], []);
        expect(restored.projects).toEqual([project]);
        expect(
            previewFormCards(
                [form],
                restored.projects,
                [project],
                [blueprint],
                restored.pendingIds,
                'employee',
                true,
                'NEWEST',
                'project',
                () => undefined,
            ),
        ).toEqual([form]);
    });

    it('previews a newly allowed project even when the previous list did not contain it', () => {
        const preview = applyPipelinePreviews(
            [blueprint],
            [],
            [
                {
                    kind: 'project',
                    id: project.id,
                    source: { ...project, doer_mode: 'BLACKLIST', doer_list: ['employee'] },
                    patch: { doer_mode: 'WHITELIST', doer_list: ['employee'] },
                },
            ],
        );
        const allowed = preview.projects.filter((item) => canSeeProject(item, [blueprint], 'employee', false));
        expect(allowed.map(({ id }) => id)).toEqual([project.id]);
        expect(
            previewFormCards(
                [],
                allowed,
                [],
                [blueprint],
                preview.pendingIds,
                'employee',
                false,
                'NEWEST',
                '',
                () => undefined,
            ),
        ).toMatchObject([{ id: form.id }]);
    });
});
