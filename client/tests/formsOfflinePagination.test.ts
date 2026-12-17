import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { reloadFormsPages } from 'features/chainlists/forms/series/FormsView.service';
import { FORMS_STORE, updateFormCards } from 'features/chainlists/forms/series/FormsView.cache';
import { readStoredList } from 'services/indexedDb';
import { jsonEqual, replaceByIdStable } from 'utils/pagination';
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

it('stores every refreshed card and drops cards no longer listed', async () => {
    const owner = 'forms-cache-owner';
    await updateFormCards(owner, () => page(1, ['gone', 'a']).items);
    const snapshot = await reloadFormsPages(
        async (number) => (number === 1 ? page(1, ['a', 'b']) : page(2, ['c', 'd'])),
        2,
        () => true,
    );
    expect(snapshot).not.toBeNull();
    await updateFormCards(owner, (cards) => replaceByIdStable(cards, snapshot!.items, jsonEqual));
    expect((await readStoredList(owner, FORMS_STORE)).map(({ id }) => id).sort()).toEqual(['a', 'b', 'c', 'd']);
});
