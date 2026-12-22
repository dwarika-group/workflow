import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { holdPendingChanges, readStoredList, updateStoredList } from 'services/indexedDb';
import { queueSignal } from 'services/apiClient';
import {
    holdSearchedDiscredit,
    onHeldDiscreditReleased,
    storedDiscreditIds,
    withHeldDiscredits,
} from 'features/performance/discredit/Discredit.pending';
import { replaceDiscreditPage } from 'features/performance/layout/Analyze/AnalyzeLayout.model';
import { settleTempItems } from 'utils/pagination';
import type { DiscreditItem } from 'features/performance/shared/service/PerformanceService';

const store = 'ListPerformanceDiscredits';

const discredit = (id: string, text: string): DiscreditItem => ({
    id,
    deductee_id: 'deductee',
    deductor_id: 'deductor',
    text,
    points: -5,
    timestamp: '2026-12-01T00:00:00.000Z',
});

describe('searched discredits while undo is pending', () => {
    it('hides a withdrawn discredit and shows the edited one until released', () => {
        const releaseWithdrawn = holdSearchedDiscredit('a', null);
        const releaseEdited = holdSearchedDiscredit('b', discredit('b', 'New'));
        const server = [discredit('a', 'A'), discredit('b', 'Old'), discredit('c', 'C')];
        expect(withHeldDiscredits(server)).toEqual([discredit('b', 'New'), discredit('c', 'C')]);
        releaseWithdrawn();
        releaseEdited();
        expect(withHeldDiscredits(server)).toBe(server);
    });

    it('notifies once per release so an open search reloads', () => {
        const listener = vi.fn();
        const unsubscribe = onHeldDiscreditReleased(listener);
        const release = holdSearchedDiscredit('a', null);
        expect(listener).not.toHaveBeenCalled();
        release();
        release();
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
    });

    it('drops every hold when the toast queue is cleared', () => {
        holdSearchedDiscredit('a', null);
        queueSignal.requestClear();
        const server = [discredit('a', 'A')];
        expect(withHeldDiscredits(server)).toBe(server);
    });
});

describe('editing a discredit found only in search results', () => {
    it('holds the store only for discredits it already lists', () => {
        const stored = [discredit('a', 'A')];
        expect(storedDiscreditIds(stored, 'a')).toEqual(['a']);
        expect(storedDiscreditIds(stored, 'searched')).toEqual([]);
    });

    it('keeps a later page load of the searched discredit in the store', async () => {
        const owner = 'discredit-search-only';
        const searched = discredit('searched', 'Old');
        await updateStoredList<DiscreditItem>(owner, store, () => [discredit('a', 'A')]);
        const release = holdPendingChanges({
            employeeId: owner,
            store,
            ids: storedDiscreditIds(await readStoredList<DiscreditItem>(owner, store), searched.id),
        });
        await updateStoredList<DiscreditItem>(owner, store, (list) => [...list, searched]);
        expect((await readStoredList<DiscreditItem>(owner, store)).map(({ id }) => id)).toEqual(['a', 'searched']);
        release();
    });

    it('shows the edit across a search reload until released', () => {
        const release = holdSearchedDiscredit('searched', discredit('searched', 'New'));
        expect(withHeldDiscredits([discredit('searched', 'Old')])).toEqual([discredit('searched', 'New')]);
        release();
        const server = [discredit('searched', 'New')];
        expect(withHeldDiscredits(server)).toBe(server);
    });
});

describe('extra discredits created with an edit', () => {
    it('settles the temp rows only after the hold is released', async () => {
        const owner = 'discredit-extras';
        const temp = discredit('temp_discredit_x', 'Extra');
        const saved = discredit('saved', 'Extra');
        await updateStoredList<DiscreditItem>(owner, store, () => [temp]);
        const release = holdPendingChanges({ employeeId: owner, store, ids: [temp.id] });
        await updateStoredList<DiscreditItem>(owner, store, (list) =>
            replaceDiscreditPage(list, 'deductee', [], new Map(), new Set()),
        );
        expect(await readStoredList<DiscreditItem>(owner, store)).toEqual([temp]);
        release();
        await updateStoredList<DiscreditItem>(owner, store, (list) => settleTempItems(list, [temp.id], [saved]));
        expect(await readStoredList<DiscreditItem>(owner, store)).toEqual([saved]);
    });
});
