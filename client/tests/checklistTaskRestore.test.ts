import { describe, it, expect } from 'vitest';
import {
    findSearchedTask,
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
