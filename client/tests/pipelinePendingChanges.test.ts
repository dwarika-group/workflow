import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import { mergeById } from 'utils/pagination';
import {
    PIPELINE_BLUEPRINTS_STORE,
    updatePipelineBlueprints,
} from 'features/pipelines/blueprints/series/Blueprint.cache';
import type { PipelineBlueprintData } from 'features/pipelines/blueprints/series/BlueprintItem.types';

type Step = PipelineBlueprintData['steps'][number];

const blueprintOf = (id: string, steps: { id: string; name: string }[]) =>
    ({ id, name: id, steps: steps as Step[], created_at: '2026-12-01T00:00:00.000Z' }) as PipelineBlueprintData;

const stepNames = async (owner: string) =>
    (await readStoredList<PipelineBlueprintData>(owner, PIPELINE_BLUEPRINTS_STORE)).map((blueprint) => ({
        id: blueprint.id,
        steps: blueprint.steps.map(({ name }) => name),
    }));

const refetch = (owner: string, server: PipelineBlueprintData[]) =>
    updatePipelineBlueprints(owner, (prev) => mergeById(server, prev));

describe('pipelines pending undo changes', () => {
    it('keeps a pending step edit and a removed blueprint when the module refetches', async () => {
        const owner = 'pipelines-pending';
        const server = [blueprintOf('a', [{ id: 's1', name: 'Old' }]), blueprintOf('b', [])];
        await refetch(owner, server);
        const queued: EnqueueOptions[] = [];
        const enqueue = (options: EnqueueOptions) => (queued.push(options), () => {});

        void updatePipelineBlueprints(owner, (prev) =>
            prev.map((b) => (b.id === 'a' ? { ...b, steps: [{ ...b.steps[0]!, name: 'New' }] } : b)),
        );
        enqueueUndoable(enqueue, {
            message: 'Step will be updated',
            failure: 'Failed to update step',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: PIPELINE_BLUEPRINTS_STORE, ids: ['a'] }],
        });
        void updatePipelineBlueprints(owner, (prev) => prev.filter((b) => b.id !== 'b'));
        enqueueUndoable(enqueue, {
            message: 'Blueprint will be removed',
            failure: 'Failed to remove blueprint',
            commit: () => Promise.resolve(),
            pending: [{ employeeId: owner, store: PIPELINE_BLUEPRINTS_STORE, ids: ['b'] }],
        });

        await refetch(owner, server);
        expect(await stepNames(owner)).toEqual([{ id: 'a', steps: ['New'] }]);

        await queued[0]!.onCommit?.();
        await queued[1]!.onCommit?.();
        await refetch(owner, [blueprintOf('a', [{ id: 's1', name: 'New' }])]);
        expect(await stepNames(owner)).toEqual([{ id: 'a', steps: ['New'] }]);
    });

    it('restores the step on undo after a refetch', async () => {
        const owner = 'pipelines-undo';
        const server = [blueprintOf('a', [{ id: 's1', name: 'One' }])];
        await refetch(owner, server);
        const queued: EnqueueOptions[] = [];
        let reverted: Promise<void> | undefined;

        void updatePipelineBlueprints(owner, (prev) => prev.map((b) => ({ ...b, steps: [] })));
        enqueueUndoable((options) => (queued.push(options), () => {}), {
            message: 'Step will be removed',
            failure: 'Failed to remove step',
            commit: () => Promise.resolve(),
            revert: () => {
                reverted = updatePipelineBlueprints(owner, (prev) =>
                    prev.map((b) => ({ ...b, steps: server[0]!.steps })),
                );
            },
            pending: [{ employeeId: owner, store: PIPELINE_BLUEPRINTS_STORE, ids: ['a'] }],
        });

        await refetch(owner, server);
        expect(await stepNames(owner)).toEqual([{ id: 'a', steps: [] }]);
        queued[0]!.onUndo?.();
        await reverted;
        expect(await stepNames(owner)).toEqual([{ id: 'a', steps: ['One'] }]);
    });
});
