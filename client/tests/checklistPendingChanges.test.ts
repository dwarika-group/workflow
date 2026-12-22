import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
    CHECKLIST_BLUEPRINTS_STORE,
    CHECKLIST_STORE,
    pendingChecklistTasks,
    updateChecklist,
    updateChecklistBlueprints,
} from 'features/checklists/layout/Main/ChecklistLayout.cache';
import { readStoredList } from 'services/indexedDb';
import { enqueueUndoable } from 'providers/ToastProvider/enqueueUndoable';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { BlueprintRule } from 'features/checklists/service/ChecklistService';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

const task = (id: string, remarks: string | null = null, repeating_id?: string) =>
    ({ id, name: id, doer_id: 'employee-1', remarks, repeating_id }) as TaskItemData as never;
const rule = (id: string) => ({ id, name: id, frequency: 'DAILY' }) as BlueprintRule;

const queue = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

describe('checklist undo holds', () => {
    it('holds a task id in every checklist store by default', () => {
        expect(pendingChecklistTasks('owner', ['a']).map(({ store }) => store)).toEqual([
            CHECKLIST_STORE.unplanned,
            CHECKLIST_STORE.repeating,
            CHECKLIST_STORE.delegated,
        ]);
    });

    it('keeps a withdrawn task hidden when the lists are refetched', async () => {
        const owner = 'checklist-withdraw';
        await updateChecklist(owner, 'unplanned', () => [task('a'), task('b')]);
        await updateChecklist(owner, 'delegated', () => [task('a')]);
        const { queued, enqueue } = queue();
        void updateChecklist(owner, 'unplanned', (tasks) => tasks.filter(({ id }) => id !== 'a'));
        void updateChecklist(owner, 'delegated', (tasks) => tasks.filter(({ id }) => id !== 'a'));
        enqueueUndoable(enqueue, {
            message: 'Task will be withdrawn',
            failure: 'Failed to withdraw task',
            commit: () => Promise.resolve(),
            pending: pendingChecklistTasks(owner, ['a']),
        });
        await updateChecklist(owner, 'unplanned', () => [task('a'), task('b')]);
        await updateChecklist(owner, 'delegated', () => [task('a')]);
        expect((await readStoredList(owner, CHECKLIST_STORE.unplanned)).map(({ id }) => id)).toEqual(['b']);
        expect(await readStoredList(owner, CHECKLIST_STORE.delegated)).toEqual([]);
        await queued[0]!.onCommit?.();
        await updateChecklist(owner, 'unplanned', () => [task('b')]);
        expect((await readStoredList(owner, CHECKLIST_STORE.unplanned)).map(({ id }) => id)).toEqual(['b']);
    });

    it('keeps edited remarks when the lists are refetched', async () => {
        const owner = 'checklist-remarks';
        await updateChecklist(owner, 'unplanned', () => [task('a', 'old')]);
        const { queued, enqueue } = queue();
        void updateChecklist(owner, 'unplanned', () => [task('a', 'new')]);
        enqueueUndoable(enqueue, {
            message: 'Remarks will be updated',
            failure: 'Failed to update remark',
            commit: () => Promise.resolve(),
            revert: () => void updateChecklist(owner, 'unplanned', () => [task('a', 'old')]),
            pending: pendingChecklistTasks(owner, ['a']),
        });
        await updateChecklist(owner, 'unplanned', () => [task('a', 'old')]);
        expect((await readStoredList<TaskItemData>(owner, CHECKLIST_STORE.unplanned))[0]?.remarks).toBe('new');
        queued[0]!.onUndo?.();
        await updateChecklist(owner, 'unplanned', (tasks) => tasks);
        expect((await readStoredList<TaskItemData>(owner, CHECKLIST_STORE.unplanned))[0]?.remarks).toBe('old');
    });

    it('keeps a discontinued rule and its tasks hidden until undo', async () => {
        const owner = 'checklist-discontinue';
        await updateChecklist(owner, 'repeating', () => [task('t1', null, 'r1'), task('t2', null, 'r2')]);
        await updateChecklistBlueprints(owner, () => [rule('r1'), rule('r2')]);
        const { queued, enqueue } = queue();
        void updateChecklist(owner, 'repeating', (tasks) => tasks.filter(({ id }) => id !== 't1'));
        void updateChecklistBlueprints(owner, (rules) => rules.filter(({ id }) => id !== 'r1'));
        enqueueUndoable(enqueue, {
            message: 'Task will be discontinued',
            failure: 'Failed to discontinue task',
            commit: () => Promise.resolve(),
            revert: () => {
                void updateChecklist(owner, 'repeating', (tasks) => [task('t1', null, 'r1'), ...tasks]);
                void updateChecklistBlueprints(owner, (rules) => [rule('r1'), ...rules]);
            },
            pending: [
                ...pendingChecklistTasks(owner, ['t1'], ['repeating']),
                { employeeId: owner, store: CHECKLIST_BLUEPRINTS_STORE, ids: ['r1'] },
            ],
        });
        await updateChecklist(owner, 'repeating', () => [task('t1', null, 'r1'), task('t2', null, 'r2')]);
        await updateChecklistBlueprints(owner, () => [rule('r1'), rule('r2')]);
        expect((await readStoredList(owner, CHECKLIST_STORE.repeating)).map(({ id }) => id)).toEqual(['t2']);
        expect((await readStoredList(owner, CHECKLIST_BLUEPRINTS_STORE)).map(({ id }) => id)).toEqual(['r2']);
        queued[0]!.onUndo?.();
        await updateChecklistBlueprints(owner, (rules) => rules);
        await updateChecklist(owner, 'repeating', (tasks) => tasks);
        expect((await readStoredList(owner, CHECKLIST_BLUEPRINTS_STORE)).map(({ id }) => id).sort()).toEqual([
            'r1',
            'r2',
        ]);
        expect((await readStoredList(owner, CHECKLIST_STORE.repeating)).map(({ id }) => id).sort()).toEqual([
            't1',
            't2',
        ]);
    });
});
