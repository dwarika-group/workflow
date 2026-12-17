import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { clearStore, getAllRecords, mergeRecords } from 'services/indexedDb';
import {
    TIMELINE_ROWS_STORE,
    removeStoredTimelines,
    updateTimelineRows,
} from 'features/chainlists/timeline/series/TimelineView.cache';
import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: null }) }));

const OWNER = 'owner-timeline';

const row = (id: string, projectId: string) => ({
    id,
    project_id: projectId,
    blueprint_id: 'bp-1',
    row: { id, points: [] } as unknown as TaskRow,
});
const tab = (projectId: string) => ({
    id: `${projectId}:bp-1:bp-1`,
    project_id: projectId,
    blueprint_id: 'bp-1',
    setting_selected_tab: 'bp-1',
});
const idsIn = async () =>
    (
        await Promise.all(
            ([TIMELINE_ROWS_STORE, 'SystemTimelineTabs'] as const).map((store) =>
                getAllRecords<{ id: string }>(OWNER, store),
            ),
        )
    )
        .flat()
        .map((r) => r.id)
        .sort();

beforeEach(async () => {
    await clearStore(OWNER, 'SystemTimelineTabs');
    await updateTimelineRows(OWNER, () => [
        row('row-live-1', 'project-live'),
        row('row-live-2', 'project-live'),
        row('row-deleted', 'project-deleted'),
        row('row-other', 'project-other'),
    ]);
    await mergeRecords(OWNER, 'SystemTimelineTabs', [tab('project-live'), tab('project-deleted')]);
});

describe('dropping stored timelines of projects that are no longer listed', () => {
    const listed = (ids: string[]) => (projectId: string) => !ids.includes(projectId);

    it('drops the rows and the remembered tab of a deleted project that was never open', async () => {
        await removeStoredTimelines(OWNER, listed(['project-live', 'project-other']));
        expect(await idsIn()).toEqual(['project-live:bp-1:bp-1', 'row-live-1', 'row-live-2', 'row-other']);
    });

    it('keeps everything when every stored project is still listed', async () => {
        await removeStoredTimelines(OWNER, listed(['project-live', 'project-deleted', 'project-other']));
        expect(await idsIn()).toHaveLength(6);
    });

    it('drops every stored timeline when no project is listed any more', async () => {
        await removeStoredTimelines(OWNER, listed([]));
        expect(await idsIn()).toEqual([]);
    });
});
