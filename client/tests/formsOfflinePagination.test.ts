import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { reloadFormsPages } from 'features/chainlists/forms/series/FormsView.service';
import { readFormsCache, writeFormsCache } from 'features/chainlists/forms/series/FormsView.cache';
import type { FormsPage } from 'features/chainlists/forms/series/FormsView.types';

const page = (number: number, ids: string[], total = 3): FormsPage => ({
    items: ids.map((id) => ({
        id,
        project_id: id,
        name: id,
        blueprint: { id, name: id },
        doer_ids: [],
        setting_internal_form_enabled: true,
        created_at: '',
        updated_at: '',
    })),
    pagination: { current_page: number, total_pages: total, has_next: number < total },
});

it('refreshes all loaded pages as one snapshot, even when entries move between pages', async () => {
    const fetchPage = vi
        .fn()
        .mockResolvedValueOnce(page(1, ['new', 'a']))
        .mockResolvedValueOnce(page(2, ['b', 'c']));
    const snapshot = await reloadFormsPages(fetchPage, 2, () => true);
    expect(fetchPage.mock.calls).toEqual([[1], [2]]);
    expect(snapshot?.items.map(({ id }) => id)).toEqual(['new', 'a', 'b', 'c']);
    expect(snapshot?.pagination).toEqual({ current_page: 2, total_pages: 3, has_next: true });
});

it('drops stale pages after shrink and abandons a superseded refresh', async () => {
    const fetchPage = vi.fn().mockResolvedValue(page(1, ['remaining'], 1));
    expect(await reloadFormsPages(fetchPage, 3, () => true)).toEqual(page(1, ['remaining'], 1));
    expect(fetchPage).toHaveBeenCalledTimes(1);
    let current = true;
    const superseded = await reloadFormsPages(
        async () => {
            current = false;
            return page(1, ['stale']);
        },
        3,
        () => current,
    );
    expect(superseded).toBeNull();
});

it('persists all refreshed pages as the regular list snapshot', async () => {
    const owner = 'forms-cache-owner';
    const order = 'read:NEWEST';
    const snapshot = await reloadFormsPages(
        async (number) => (number === 1 ? page(1, ['a', 'b']) : page(2, ['c', 'd'])),
        2,
        () => true,
    );
    expect(snapshot).not.toBeNull();
    await writeFormsCache(owner, order, snapshot!);
    expect(await readFormsCache(owner, order)).toMatchObject(page(2, ['a', 'b', 'c', 'd']));
});
