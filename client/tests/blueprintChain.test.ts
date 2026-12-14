import { describe, it, expect } from 'vitest';
import {
    withLinkedParents,
    withLiveProjectForms,
    withPendingNewProjects,
} from 'features/pipelines/layout/Main/PipelinesLayout.model';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import { isTempId } from 'features/pipelines/blueprints/series/BlueprintItem.model';
import type { PipelineBlueprintData, PipelineStep } from 'features/pipelines/blueprints/series/BlueprintItem.types';

const link = (id: string, targetId: string | null, independent = false) =>
    ({
        id,
        type: 'LINK',
        link_blueprint: targetId ? { id: targetId, name: `Name of ${targetId}` } : null,
        setting_independent_form: independent,
    }) as PipelineStep;
const plainStep = (id: string) =>
    ({ id, type: 'STEP', link_blueprint: null, setting_independent_form: false }) as PipelineStep;

const blueprint = (id: string, overrides: Partial<PipelineBlueprintData> = {}) =>
    ({
        id,
        name: `Name of ${id}`,
        form: [],
        steps: [],
        parents: [],
        has_projects: false,
        setting_independent_form: false,
        ...overrides,
    }) as PipelineBlueprintData;

const ref = (id: string) => ({ id, name: `Name of ${id}` });
const find = (list: PipelineBlueprintData[], id: string) => list.find((b) => b.id === id)!;

describe('the chain follows the link steps', () => {
    const parent = blueprint('p', { steps: [plainStep('s1'), link('s2', 'c')] });
    const child = blueprint('c', { parents: [ref('p')] });

    it('drops the parent chip the moment the parent is removed', () => {
        expect(find(withLinkedParents([child]), 'c').parents).toEqual([]);
    });

    it('counts down when one of two parents is removed', () => {
        const other = blueprint('q', { steps: [link('s3', 'c')] });
        const shared = blueprint('c', { parents: [ref('p'), ref('q')] });
        expect(find(withLinkedParents([other, shared]), 'c').parents).toEqual([ref('q')]);
    });

    it('brings the parent chip back when the parent returns', () => {
        expect(find(withLinkedParents([parent, blueprint('c')]), 'c').parents).toEqual([ref('p')]);
    });

    it('shows a parent as soon as a link step is added, and removes it with the step', () => {
        const withStep = blueprint('p', { steps: [link('temp_step_1', 'c')] });
        expect(find(withLinkedParents([withStep, blueprint('c')]), 'c').parents).toEqual([ref('p')]);
        expect(find(withLinkedParents([blueprint('p'), child]), 'c').parents).toEqual([]);
    });

    it('moves the parent when a link step points somewhere else', () => {
        const moved = blueprint('p', { steps: [link('s2', 'd')] });
        const result = withLinkedParents([moved, child, blueprint('d')]);
        expect(find(result, 'c').parents).toEqual([]);
        expect(find(result, 'd').parents).toEqual([ref('p')]);
    });

    it('links blueprints that are still being imported', () => {
        const importedParent = blueprint('temp_1', { steps: [link('temp_step_0_0', 'temp_2')] });
        expect(find(withLinkedParents([importedParent, blueprint('temp_2')]), 'temp_2').parents).toEqual([
            ref('temp_1'),
        ]);
    });

    it('follows a parent rename', () => {
        const renamed = blueprint('p', { name: 'New name', steps: [link('s2', 'c')] });
        expect(find(withLinkedParents([renamed, child]), 'c').parents).toEqual([{ id: 'p', name: 'New name' }]);
    });

    it('renames the link step that points at a renamed blueprint', () => {
        const renamedChild = blueprint('c', { name: 'New child name', parents: [ref('p')] });
        const steps = find(withLinkedParents([parent, renamedChild]), 'p').steps;
        expect(steps[1]!.link_blueprint).toEqual({ id: 'c', name: 'New child name' });
        expect(steps[0]).toBe(parent.steps[0]);
    });

    it('keeps the independent form flag in step with the remaining links', () => {
        const independent = blueprint('p', { steps: [link('s2', 'c', true)] });
        const plain = blueprint('q', { steps: [link('s3', 'c')] });
        const shared = blueprint('c', { parents: [ref('p'), ref('q')], setting_independent_form: true });
        expect(find(withLinkedParents([independent, plain, shared]), 'c').setting_independent_form).toBe(true);
        expect(find(withLinkedParents([plain, shared]), 'c').setting_independent_form).toBe(false);
    });

    it('leaves blueprints alone when nothing about them changed, whatever the order', () => {
        const first = blueprint('a', { steps: [link('s1', 'c')] });
        const second = blueprint('b', { steps: [link('s2', 'c')] });
        const shared = blueprint('c', { parents: [ref('b'), ref('a')] });
        const result = withLinkedParents([first, second, shared]);
        expect(result[0]).toBe(first);
        expect(result[1]).toBe(second);
        expect(result[2]).toBe(shared);
    });
});

describe('project cards follow their blueprint', () => {
    const project = { id: 'x', name: 'Project', blueprint: { id: 'a', name: 'Old name' } } as PipelineProjectData;

    it('shows the new blueprint name during the undo window', () => {
        const [next] = withLiveProjectForms([project], [blueprint('a', { name: 'New name' })]);
        expect(next!.blueprint.name).toBe('New name');
    });

    it('updates linked forms when a link is added, removed, renamed, or switched to independent', () => {
        const independent = { ...link('link', 'b'), setting_independent_form: true };
        const normal = { ...independent, setting_independent_form: false };
        const child = blueprint('b', { name: 'Renamed child', steps: [link('nested', 'c')] });
        const descendant = blueprint('c');
        const forms = (steps: typeof child.steps) =>
            withLiveProjectForms([project], [blueprint('a', { steps }), child, descendant])[0]?.forms ?? [];

        expect(forms([independent]).map(({ name }) => name)).toEqual(['Name of a', 'Renamed child']);
        expect(forms([normal]).map(({ name }) => name)).toEqual(['Name of a']);
        expect(forms([])).toEqual([]);
    });

    it('leaves the project alone when nothing changed or the blueprint is unknown', () => {
        const same = { ...project, blueprint: { id: 'a', name: 'Name of a' } };
        expect(withLiveProjectForms([same], [blueprint('a')])[0]).toBe(same);
        expect(withLiveProjectForms([project], [])[0]).toBe(project);
    });
});

describe('a project being created counts straight away', () => {
    const list = [blueprint('a'), blueprint('b', { has_projects: true }), blueprint('c')];

    it('marks the blueprint as having projects while the new project is temporary', () => {
        const result = withPendingNewProjects(list, { a: new Set(['temp_project_1']) }, isTempId);
        expect(find(result, 'a').has_projects).toBe(true);
        expect(find(result, 'c')).toBe(list[2]);
    });

    it('does not count a project that is only being removed', () => {
        expect(find(withPendingNewProjects(list, { a: new Set(['real-id']) }, isTempId), 'a').has_projects).toBe(false);
    });

    it('goes back when the new project is undone', () => {
        expect(find(withPendingNewProjects(list, {}, isTempId), 'a').has_projects).toBe(false);
    });
});
