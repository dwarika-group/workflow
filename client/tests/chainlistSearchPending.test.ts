import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { applyPendingChanges, holdPendingChanges, updateStoredList } from 'services/indexedDb';
import type { StoredTimelineRow } from 'features/chainlists/timeline/series/TimelineView.cache';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

const TIMELINE_ROWS_STORE = 'ListChainlistTimeline';
const WORKSPACE_STORE = 'ListChainlistWorkspace';

type Task = { id: string; remarks: string | null };

const row = (id: string, resolution: string | null) =>
    ({ id, points: [{ id: `${id}-task`, resolution }] }) as unknown as TaskRow;

const toSearchRow = (record: StoredTimelineRow): TaskRow => record.row;

describe('chainlist search results during a pending undo', () => {
    it('shows the held timeline row instead of the stale search row', async () => {
        const owner = 'chainlist-search-timeline';
        const resolved = row('row-1', 'DONE');
        await updateStoredList<StoredTimelineRow>(owner, TIMELINE_ROWS_STORE, () => [
            { id: 'row-1', project_id: 'p', blueprint_id: 'b', row: resolved },
        ]);
        const release = holdPendingChanges({ employeeId: owner, store: TIMELINE_ROWS_STORE, ids: ['row-1'] });
        await updateStoredList(owner, TIMELINE_ROWS_STORE, (records) => records);
        const other = row('row-2', null);
        const stale = [row('row-1', null), other];
        const shown = applyPendingChanges(owner, TIMELINE_ROWS_STORE, stale, toSearchRow);
        expect(shown).toEqual([resolved, other]);
        expect(shown[1]).toBe(other);
        release();
        expect(applyPendingChanges(owner, TIMELINE_ROWS_STORE, stale, toSearchRow)).toBe(stale);
    });

    it('hides a resolved workspace task and keeps edited remarks in stale search results', async () => {
        const owner = 'chainlist-search-workspace';
        await updateStoredList<Task>(owner, WORKSPACE_STORE, () => [
            { id: 'done', remarks: null },
            { id: 'edited', remarks: 'Old' },
        ]);
        await updateStoredList<Task>(owner, WORKSPACE_STORE, () => [{ id: 'edited', remarks: 'New' }]);
        const release = holdPendingChanges({ employeeId: owner, store: WORKSPACE_STORE, ids: ['done', 'edited'] });
        await updateStoredList(owner, WORKSPACE_STORE, (records) => records);
        const stale: Task[] = [
            { id: 'done', remarks: null },
            { id: 'edited', remarks: 'Old' },
        ];
        expect(applyPendingChanges(owner, WORKSPACE_STORE, stale)).toEqual([{ id: 'edited', remarks: 'New' }]);
        release();
        expect(applyPendingChanges(owner, WORKSPACE_STORE, stale)).toBe(stale);
    });
});
