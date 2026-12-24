import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { applyListUpdate } from 'services/indexedDb';

type Project = { id: string; name: string; blueprint: string };

const openTab = async () => {
    vi.resetModules();
    return import('services/indexedDb');
};

const settleOrInsert = (real: Project, ownsTemp: (id: string) => boolean) => (prev: Project[]) => {
    if (prev.some(({ id }) => id === real.id)) return prev;
    const temp = prev.find((p) => ownsTemp(p.id) && p.name === real.name && p.blueprint === real.blueprint);
    return temp ? prev.map((p) => (p.id === temp.id ? real : p)) : [real, ...prev];
};

describe('applyListUpdate', () => {
    it('hides foreign records from the updater and never removes them', () => {
        const current = [
            { id: 'a', name: 'A', blueprint: 'b1' },
            { id: 'temp_other', name: 'New', blueprint: 'b1' },
        ];
        const seen: string[][] = [];
        const result = applyListUpdate(
            current,
            (records) => {
                seen.push(records.map(({ id }) => id));
                return [];
            },
            (id) => id === 'temp_other',
        );
        expect(seen).toEqual([['a']]);
        expect(result.removedIds).toEqual(['a']);
        expect(result.next).toEqual([]);
    });

    it('keeps one record per id, the last one winning', () => {
        const first = { id: 'p1', name: 'First', blueprint: 'b1' };
        const second = { id: 'p1', name: 'Second', blueprint: 'b1' };
        const result = applyListUpdate<Project>(
            [],
            () => [first, second],
            () => false,
        );
        expect(result.next).toEqual([second]);
        expect(result.changed).toEqual([second]);
    });

    it('reports only new or replaced records as changed', () => {
        const kept = { id: 'a', name: 'A', blueprint: 'b1' };
        const added = { id: 'b', name: 'B', blueprint: 'b1' };
        const result = applyListUpdate<Project>(
            [kept],
            (records) => [...records, added],
            () => false,
        );
        expect(result.changed).toEqual([added]);
        expect(result.removedIds).toEqual([]);
    });
});

describe('stored lists shared by two tabs', () => {
    const store = 'ListPipelineProjects';

    it('shows one card in the other tab when the real project arrives by socket', async () => {
        const owner = 'two-tabs-project';
        const tabA = await openTab();
        const tabB = await openTab();
        await tabA.readStoredList<Project>(owner, store);
        await tabB.readStoredList<Project>(owner, store);

        const temp = { id: 'temp_project_1_0', name: 'Tower', blueprint: 'b1' };
        await tabA.updateStoredList<Project>(owner, store, (prev) => [temp, ...prev]);
        expect((await tabA.readStoredList<Project>(owner, store)).map(({ id }) => id)).toEqual([temp.id]);
        expect(await tabB.readStoredList<Project>(owner, store)).toEqual([]);

        const real = { id: 'p1', name: 'Tower', blueprint: 'b1' };
        await tabB.updateStoredList<Project>(
            owner,
            store,
            settleOrInsert(real, () => false),
        );
        expect((await tabB.readStoredList<Project>(owner, store)).map(({ id }) => id)).toEqual(['p1']);

        await tabA.updateStoredList<Project>(owner, store, (prev) =>
            prev.some(({ id }) => id === real.id) ? prev.filter(({ id }) => id !== temp.id) : prev,
        );
        expect((await tabA.readStoredList<Project>(owner, store)).map(({ id }) => id)).toEqual(['p1']);
        expect((await tabB.readStoredList<Project>(owner, store)).map(({ id }) => id)).toEqual(['p1']);
    });

    it('keeps a tab’s pending temp when another tab replaces the list from a fetch', async () => {
        const owner = 'two-tabs-replace';
        const tabA = await openTab();
        const tabB = await openTab();
        await tabA.readStoredList<Project>(owner, store);
        await tabB.readStoredList<Project>(owner, store);

        const temp = { id: 'temp_project_2_0', name: 'Bridge', blueprint: 'b1' };
        await tabA.updateStoredList<Project>(owner, store, (prev) => [temp, ...prev]);
        await tabB.updateStoredList<Project>(owner, store, () => [{ id: 'p0', name: 'Old', blueprint: 'b1' }]);

        expect((await tabA.readStoredList<Project>(owner, store)).map(({ id }) => id).sort()).toEqual(['p0', temp.id]);
        expect((await tabB.readStoredList<Project>(owner, store)).map(({ id }) => id)).toEqual(['p0']);
    });

    it('tells the other tab to read again after a write', async () => {
        const owner = 'two-tabs-notify';
        const tabA = await openTab();
        const tabB = await openTab();
        const listener = vi.fn();
        const unsubscribe = tabB.subscribeStore(owner, store, listener);
        await tabA.updateStoredList<Project>(owner, store, () => [{ id: 'p1', name: 'Tower', blueprint: 'b1' }]);
        await vi.waitFor(() => expect(listener).toHaveBeenCalled());
        unsubscribe();
    });
});
