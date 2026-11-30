import { describe, it, expect } from 'vitest';
import {
    completeSearchedTask,
    findSearchedTask,
    orderChecklistTasks,
    restoreById,
    restoreSearchedTask,
} from 'features/checklists/layout/Main/ChecklistLayout.model';
import type { SearchResults } from 'features/checklists/layout/Main/ChecklistLayout.types';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

const task = (id: string, name = id) => ({ id, name }) as TaskItemData;
const tab = (...tasks: TaskItemData[]) => ({ tasks, page: 1, hasNext: false });

describe('undoing one checklist task', () => {
    it('puts a removed task back without touching the others', () => {
        const other = task('b');
        expect(restoreById([other], task('a')).map((t) => t.id)).toEqual(['a', 'b']);
    });

    it('replaces a changed task in place', () => {
        const list = [task('a', 'changed'), task('b')];
        expect(restoreById(list, task('a', 'original')).map((t) => t.name)).toEqual(['original', 'b']);
    });

    it('leaves the list alone when the task was never in it', () => {
        const list = [task('b')];
        expect(restoreById(list, undefined)).toBe(list);
    });

    it('restores search results only in the tabs that held the task', () => {
        const before: SearchResults = { unplanned: tab(task('a')), delegated: tab(), repeating: tab() };
        const searched = findSearchedTask(before, 'a');
        const after: SearchResults = { unplanned: tab(), delegated: tab(), repeating: tab() };
        const restored = restoreSearchedTask(after, searched);
        expect(restored.unplanned.tasks.map((t) => t.id)).toEqual(['a']);
        expect(restored.delegated.tasks).toEqual([]);
        expect(restored.repeating.tasks).toEqual([]);
    });
});

describe('completing a task in search results', () => {
    it.each([true, false])('sets the verification timestamp only for self-completion (%s)', (isSelf) => {
        const now = '2026-11-30T12:00:00.000Z';
        const pending = { ...task('a'), completed_at: null, verified_at: null };
        const other = task('b');
        const results: SearchResults = { unplanned: tab(pending, other), delegated: tab(), repeating: tab() };

        const updated = completeSearchedTask(results, 'a', now, isSelf);
        expect(updated.unplanned.tasks).toEqual([
            { ...pending, completed_at: now, verified_at: isSelf ? now : null },
            other,
        ]);
        expect(restoreSearchedTask(updated, findSearchedTask(results, 'a'))).toEqual(results);
    });
});

describe('checklist order after a live assignment', () => {
    it('places a new task among the existing due dates in either order and filters by due year', () => {
        const early = { ...task('a'), planned_at: '2026-06-01T00:00:00.000Z' };
        const late = { ...task('d'), planned_at: '2026-06-08T00:00:00.000Z' };
        const mid = { ...task('b'), planned_at: '2026-06-04T00:00:00.000Z' };
        const assigned = { ...task('c'), planned_at: '2026-06-04' };
        const nextYear = { ...task('e'), planned_at: '2027-01-01' };
        const tasks = [assigned, late, mid, nextYear, early];

        expect(orderChecklistTasks(tasks, { order: 'OLDEST', year: 2026 })).toEqual([early, mid, assigned, late]);
        expect(orderChecklistTasks(tasks, { order: 'NEWEST', year: 2026 })).toEqual([late, assigned, mid, early]);
        expect(orderChecklistTasks(tasks, { order: 'NEWEST', year: 2027 })).toEqual([nextYear]);
    });
});
