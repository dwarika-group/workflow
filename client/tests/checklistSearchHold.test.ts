import { describe, expect, it } from 'vitest';
import { heldSearchTasks, withHeldSearchTasks } from 'features/checklists/layout/Main/ChecklistLayout.model';
import type { SearchResults } from 'features/checklists/layout/Main/ChecklistLayout.types';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

const task = (id: string, completed_at: string | null = null, repeating_id?: string) =>
    ({
        id,
        name: id,
        doer_id: 'employee-1',
        completed_at,
        repeating_id,
        kind: repeating_id ? 'repeating' : 'unplanned',
    }) as TaskItemData;
const tab = (...tasks: TaskItemData[]) => ({ tasks, page: 1, hasNext: false });
const byId = (id: string) => (item: TaskItemData) => item.id === id;
const ids = (tasks: TaskItemData[]) => tasks.map(({ id }) => id);

describe('checklist search holds', () => {
    it('keeps a completed searched task when a refetch returns the old version', () => {
        const done = task('a', '2026-12-22T10:00:00Z');
        const next = withHeldSearchTasks([task('a'), task('b')], [{ match: byId('a'), tasks: [done] }]);
        expect(next).toContainEqual(done);
        expect(ids(next).sort()).toEqual(['a', 'b']);
    });

    it('keeps a withdrawn task hidden when a refetch brings it back', () => {
        expect(ids(withHeldSearchTasks([task('a'), task('b')], [{ match: byId('a'), tasks: [] }]))).toEqual(['b']);
    });

    it('keeps every task of a discontinued rule hidden', () => {
        const ofRule = (item: TaskItemData) => item.kind === 'repeating' && item.repeating_id === 'r';
        const incoming = [task('a', null, 'r'), task('b', null, 'r'), task('c', null, 'other')];
        expect(ids(withHeldSearchTasks(incoming, [{ match: ofRule, tasks: [] }]))).toEqual(['c']);
    });

    it('returns the fetched tasks unchanged without holds', () => {
        const incoming = [task('a')];
        expect(withHeldSearchTasks(incoming, [])).toBe(incoming);
    });

    it('captures the held tasks of every tab', () => {
        const results: SearchResults = {
            unplanned: tab(task('a'), task('b')),
            repeating: tab(),
            delegated: tab(task('a')),
        };
        const held = heldSearchTasks(results, byId('a'));
        expect([ids(held.unplanned), ids(held.repeating), ids(held.delegated)]).toEqual([['a'], [], ['a']]);
    });
});
