import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import { getAllRecords, mergeRecords, reconcileRecords } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { removeCachedTimelinesExcept } from 'features/chainlists/timeline/series/TimelineView.cache';

vi.mock('providers/AuthProvider', () => ({ useAuthContext: () => ({ user: null }) }));

const STORE: IndexedDbStore = 'DataChainlistTimeline';
const OWNER = 'owner-timeline';

interface CachedRecord {
    id: string;
    project_id: string;
    blueprint_id: string;
    points?: unknown[];
    setting_selected_tab?: string;
    created_at: number;
    updated_at: number;
}

const row = (id: string, projectId: string) => ({ id, project_id: projectId, blueprint_id: 'bp-1', points: [] });
const tab = (projectId: string) => ({
    id: `${projectId}:bp-1:bp-1`,
    project_id: projectId,
    blueprint_id: 'bp-1',
    setting_selected_tab: 'bp-1',
});
const idsIn = async () => (await getAllRecords<CachedRecord>(OWNER, STORE)).map((r) => r.id).sort();

beforeEach(async () => {
    await reconcileRecords<CachedRecord>(OWNER, STORE, []);
    await mergeRecords<CachedRecord>(OWNER, STORE, [
        row('row-live-1', 'project-live'),
        row('row-live-2', 'project-live'),
        tab('project-live'),
        row('row-deleted', 'project-deleted'),
        tab('project-deleted'),
        row('row-other', 'project-other'),
    ]);
});

describe('dropping cached timelines of projects that are no longer listed', () => {
    it('drops the rows and the remembered tab of a deleted project that was never open', async () => {
        await removeCachedTimelinesExcept(OWNER, new Set(['project-live', 'project-other']));
        expect(await idsIn()).toEqual(['project-live:bp-1:bp-1', 'row-live-1', 'row-live-2', 'row-other']);
    });

    it('keeps everything when every cached project is still listed', async () => {
        await removeCachedTimelinesExcept(OWNER, new Set(['project-live', 'project-deleted', 'project-other']));
        expect(await idsIn()).toHaveLength(6);
    });

    it('drops every cached timeline when no project is listed any more', async () => {
        await removeCachedTimelinesExcept(OWNER, new Set());
        expect(await idsIn()).toEqual([]);
    });
});
