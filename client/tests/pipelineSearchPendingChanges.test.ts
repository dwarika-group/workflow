import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { applyPendingChanges, readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { PIPELINE_PROJECTS_STORE, updatePipelineProjects } from 'features/pipelines/projects/series/Project.cache';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';

const projectOf = (id: string, name = id) => ({ id, name }) as PipelineProjectData;

const names = (owner: string, items: PipelineProjectData[]) =>
    applyPendingChanges(owner, PIPELINE_PROJECTS_STORE, items).map(({ id, name }) => `${id}:${name}`);

const settled = async (owner: string) => {
    await readStoredList(owner, PIPELINE_PROJECTS_STORE);
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const queue = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

describe('pipeline search results with pending undo changes', () => {
    it('hides removed projects and keeps edits when the search reruns, then follows undo', async () => {
        const owner = 'pipeline-search-pending';
        await updatePipelineProjects(owner, () => [projectOf('a', 'Old'), projectOf('b')]);
        const { queued, enqueue } = queue();

        await updatePipelineProjects(owner, (prev) => prev.map((p) => (p.id === 'a' ? projectOf('a', 'New') : p)));
        enqueueUndoable(enqueue, {
            message: 'Project will be updated',
            failure: 'Failed to update project',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: PIPELINE_PROJECTS_STORE, ids: ['a'] }],
        });
        await updatePipelineProjects(owner, (prev) => prev.filter((p) => p.id !== 'b'));
        enqueueUndoable(enqueue, {
            message: 'Project will be removed',
            failure: 'Failed to remove project',
            commit: () => Promise.resolve(),
            revert: () => {},
            pending: [{ employeeId: owner, store: PIPELINE_PROJECTS_STORE, ids: ['b'] }],
        });
        await settled(owner);

        const server = [projectOf('a', 'Old'), projectOf('b'), projectOf('c')];
        expect(names(owner, server)).toEqual(['a:New', 'c:c']);

        queued[1]!.onUndo?.();
        expect(names(owner, server)).toEqual(['a:New', 'b:b', 'c:c']);
        await queued[0]!.onCommit?.();
        expect(names(owner, server)).toEqual(['a:Old', 'b:b', 'c:c']);
    });

    it('hides a search-only project the user removed but keeps a search-only edit visible', async () => {
        const owner = 'pipeline-search-only';
        const { enqueue } = queue();
        enqueueUndoable(enqueue, {
            message: 'Project will be updated',
            failure: 'Failed to update project',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: PIPELINE_PROJECTS_STORE, ids: [] }],
        });
        enqueueUndoable(enqueue, {
            message: 'Project will be removed',
            failure: 'Failed to remove project',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: PIPELINE_PROJECTS_STORE, ids: ['y'] }],
        });
        await settled(owner);

        expect(names(owner, [projectOf('x'), projectOf('y')])).toEqual(['x:x']);
    });
});
