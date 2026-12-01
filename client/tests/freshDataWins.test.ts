import { describe, expect, it } from 'vitest';
import { jsonEqual, mergeById, replaceByIdStable } from 'utils/pagination';

interface Project {
    id: string;
    name: string;
    form_settings: Record<string, { setting_internal_form_enabled: boolean; setting_external_form_enabled: boolean }>;
}

const project = (id: string, internal: boolean, name = id): Project => ({
    id,
    name,
    form_settings: { bp: { setting_internal_form_enabled: internal, setting_external_form_enabled: false } },
});

const applyFresh = (shown: Project[], fresh: Project[]) => replaceByIdStable(shown, fresh, jsonEqual);

describe('opening on a device that already holds a cached copy', () => {
    it('shows the form as switched on when the server says so, not the cached off', () => {
        const cached = [project('p1', false)];
        const shown = mergeById([], cached);

        const result = applyFresh(shown, [project('p1', true)]);

        expect(result[0]!.form_settings.bp!.setting_internal_form_enabled).toBe(true);
    });

    it('shows every field the server changed, such as the name', () => {
        const result = applyFresh([project('p1', true, 'Old name')], [project('p1', true, 'New name')]);
        expect(result[0]!.name).toBe('New name');
    });

    it('keeps the same object when nothing changed, so nothing re-renders', () => {
        const shown = [project('p1', true)];
        expect(applyFresh(shown, [project('p1', true)])[0]).toBe(shown[0]);
    });

    it('drops what the server no longer returns and adds what the cache lacked, in server order', () => {
        const shown = [project('gone', true), project('stay', true)];
        const result = applyFresh(shown, [project('new', false), project('stay', true)]);
        expect(result.map((p) => p.id)).toEqual(['new', 'stay']);
        expect(result[1]).toBe(shown[1]);
    });

    it('never lets a stale copy beat fresh data for any item in the list', () => {
        const shown = [project('a', false), project('b', false), project('c', false)];
        const fresh = [project('a', true), project('b', false), project('c', true)];
        const result = applyFresh(shown, fresh);
        expect(result.map((p) => p.form_settings.bp!.setting_internal_form_enabled)).toEqual([true, false, true]);
    });
});

describe('merging pages while live items arrive', () => {
    it('shows one card per ID even when an item is present in the loaded list and the next page', () => {
        const live = [project('first', true), project('overlap', false)];
        const page = [project('overlap', true), project('last', true), project('last', false)];
        const shown = mergeById(live, page);
        expect(shown.map((item) => item.id)).toEqual(['first', 'overlap', 'last']);
        expect(shown[1]).toBe(page[0]);
        expect(shown[2]).toBe(page[2]);
    });
});

describe('cached items arriving before the fresh response', () => {
    it('are replaced by cached data only where the list has no newer copy', () => {
        const merged = mergeById([project('live', true)], [project('cached', false)]);
        expect(merged.map((p) => p.id)).toEqual(['live', 'cached']);
    });
});
