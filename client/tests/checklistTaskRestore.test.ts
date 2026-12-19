import { resolveRemarksEdit, syncRemarksDraft } from 'features/checklists/dialog/Remarks/ChecklistRemarksDialog.model';
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import {
    completeSearchedTask,
    findSearchedTask,
    orderChecklistTasks,
    previewRepeatingDates,
    replaceChecklistPage,
    restoreSearchedTask,
} from 'features/checklists/layout/Main/ChecklistLayout.model';
import { restoreById } from 'utils/pagination';
import { CHECKLIST_STORE, updateChecklist } from 'features/checklists/layout/Main/ChecklistLayout.cache';
import { readStoredList } from 'services/indexedDb';
import type { SearchResults } from 'features/checklists/layout/Main/ChecklistLayout.types';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

const task = (id: string, name = id) => ({ id, name, doer_id: 'employee-1' }) as TaskItemData;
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
    it('keeps a socket arrival when a first-page response was requested before the task arrived', () => {
        const early = { ...task('a'), planned_at: '2026-12-01' };
        const middle = { ...task('b'), planned_at: '2026-12-02' };
        const late = { ...task('c'), planned_at: '2026-12-03' };
        const updated = replaceChecklistPage([middle, late], [early, late], new Set([middle.id]), []);
        expect(orderChecklistTasks(updated, { order: 'OLDEST' })).toEqual([early, middle, late]);
        expect(orderChecklistTasks(updated, { order: 'NEWEST' })).toEqual([late, middle, early]);
    });

    it('places a new task among the existing due dates in either order across years', () => {
        const early = { ...task('a'), planned_at: '2026-06-01T00:00:00.000Z' };
        const late = { ...task('d'), planned_at: '2026-06-08T00:00:00.000Z' };
        const mid = { ...task('b'), planned_at: '2026-06-04T00:00:00.000Z' };
        const assigned = { ...task('c'), planned_at: '2026-06-04' };
        const nextYear = { ...task('e'), planned_at: '2027-01-01' };
        const tasks = [assigned, late, mid, nextYear, early];

        expect(orderChecklistTasks(tasks, { order: 'OLDEST' })).toEqual([early, mid, assigned, late, nextYear]);
        expect(orderChecklistTasks(tasks, { order: 'NEWEST' })).toEqual([nextYear, late, assigned, mid, early]);
    });
});

describe('Checklist list store', () => {
    it.each(['unplanned', 'repeating', 'delegated'] as const)(
        'replaces a %s task whole when a fresh page arrives',
        async (kind) => {
            const owner = `checklist-store-${kind}`;
            const row = { ...task('a'), kind, ...(kind === 'repeating' && { frequency: 'DAILY' }) } as TaskItemData;
            const { remarks: _remarks, ...withoutRemarks } = row;
            await updateChecklist(owner, kind, () => [{ ...row, remarks: 'old remark' }] as never);
            await updateChecklist(owner, kind, (tasks) =>
                replaceChecklistPage(tasks, [withoutRemarks as never], new Set(), []),
            );
            expect(await readStoredList(owner, CHECKLIST_STORE[kind])).toEqual([withoutRemarks]);
        },
    );

    it('keeps pending temp tasks and arrivals but drops tasks missing from a fresh page', async () => {
        const owner = 'checklist-store-page';
        const rows = ['kept', 'stale', 'arrived', 'temp_1'].map((id) => ({
            ...task(id),
            kind: 'unplanned' as const,
            assigner_id: 'me',
        }));
        await updateChecklist(owner, 'unplanned', () => rows);
        await updateChecklist(owner, 'unplanned', (tasks) =>
            replaceChecklistPage(tasks, [rows[0]], new Set(['arrived']), ['temp_1']),
        );
        expect((await readStoredList(owner, CHECKLIST_STORE.unplanned)).map(({ id }) => id).sort()).toEqual([
            'arrived',
            'kept',
            'temp_1',
        ]);
    });
});

describe('synchronizing remarks in an open dialog', () => {
    it('adopts the saved text if there are no local edits', () => {
        const draft = { task: { ...task('a'), remarks: 'Old' }, type: 'remarks' as const };
        const updated = syncRemarksDraft(draft, 'a', 'New');
        expect(resolveRemarksEdit(updated!.task.remarks!, null)).toEqual({
            value: 'New',
            pending: null,
            savedRemarkChanged: false,
        });
        expect(syncRemarksDraft(draft, 'other', 'New')).toBe(draft);
    });

    it('preserves a local draft and reports a conflicting saved value', () => {
        const edit = { value: 'My draft ', basedOn: 'Old' };
        expect(resolveRemarksEdit('New', edit)).toEqual({
            value: 'My draft ',
            pending: edit,
            savedRemarkChanged: true,
        });
        expect(resolveRemarksEdit('My draft ', edit).pending).toBeNull();
        expect(resolveRemarksEdit('Old', { value: 'Old ', basedOn: 'Old' }).value).toBe('Old ');
    });

    it('matches remote edits to a repeating blueprint even when another occurrence was edited', () => {
        const draft = {
            task: { ...task('a'), kind: 'repeating' as const, repeating_id: 'rule-a', frequency: 'DAILY' as const },
            type: 'remarks' as const,
        };
        expect(syncRemarksDraft(draft, 'rule-a', 'Shared', 'repeating').task.remarks).toBe('Shared');
        expect(syncRemarksDraft(draft, 'rule-b', 'Shared', 'repeating')).toBe(draft);
    });
});

describe('local repeating checklist preview', () => {
    const unavailable = (date: string) => ['2028-01-31', '2028-02-01'].includes(date);

    it('carries a blocked weekly occurrence to the next available day within the preview', () => {
        expect(previewRepeatingDates('2028-01-24', '2028-02-03', 'WEEKLY', unavailable)).toEqual([
            '2028-01-24',
            '2028-02-02',
        ]);
        expect(previewRepeatingDates('2028-01-24', '2028-02-01', 'WEEKLY', unavailable)).toEqual(['2028-01-24']);
    });

    it('does not duplicate daily dates and clamps short months', () => {
        expect(previewRepeatingDates('2028-01-30', '2028-02-03', 'DAILY', unavailable)).toEqual([
            '2028-01-30',
            '2028-02-02',
            '2028-02-03',
        ]);
        expect(previewRepeatingDates('2028-01-31', '2028-03-31', 'MONTHLY', () => false)).toEqual([
            '2028-01-31',
            '2028-02-29',
            '2028-03-31',
        ]);
    });
});
