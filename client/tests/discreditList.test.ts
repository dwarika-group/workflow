import { describe, expect, it } from 'vitest';
import {
    appendDiscreditPage,
    replaceDiscreditPage,
    tempDiscreditId,
    withCreatedDiscredit,
} from 'features/performance/layout/Analyze/AnalyzeLayout.model';

const item = (id: string, text: string) => ({ id, text, points: -5 });

describe('incoming discredits', () => {
    it('preserves a matching draft until its own undo action commits', () => {
        const draft = item(tempDiscreditId(), 'Late');
        const incoming = item('saved-by-another-user', 'Late');
        const list = withCreatedDiscredit([draft], incoming);
        expect(list).toEqual([incoming, draft]);
        expect(list.filter(({ id }) => id !== draft.id)).toEqual([incoming]);
    });

    it('adds a saved discredit only once when both socket and HTTP responses arrive', () => {
        const created = item('saved', 'Late');
        const list = withCreatedDiscredit([item('old', 'Absent')], created);
        expect(list.map(({ id }) => id)).toEqual(['saved', 'old']);
        expect(withCreatedDiscredit(list, created)).toBe(list);
    });
});

describe('stored discredits', () => {
    const row = (id: string, text: string, deductee_id = 'deductee') => ({ id, text, points: -5, deductee_id });

    it('swaps a committed draft for the saved discredit', () => {
        const draft = row(tempDiscreditId(), 'Late');
        expect(withCreatedDiscredit([draft], row('saved', 'Late'), new Set([draft.id]))).toEqual([
            row('saved', 'Late'),
        ]);
    });

    it('replaces the first page of one deductee and keeps drafts, arrivals and other deductees', () => {
        const draft = row(tempDiscreditId(), 'Draft');
        const committed = row(tempDiscreditId(), 'Saved now');
        const list = [row('stale', 'Gone'), row('arrived', 'New'), row('other', 'Keep', 'someone'), draft, committed];
        const next = replaceDiscreditPage(
            list,
            'deductee',
            [row('fresh', 'Fresh'), row('withdrawn', 'Withdrawn'), row('saved', 'Saved now')],
            new Map([
                ['arrived', true],
                ['withdrawn', false],
            ]),
            new Set([committed.id]),
        );
        expect(next.map(({ id }) => id)).toEqual(['arrived', 'other', draft.id, 'fresh', 'saved']);
    });

    it('appends a page without bringing back a withdrawn discredit', () => {
        const next = appendDiscreditPage(
            [row('a', 'A')],
            [row('a', 'A edited'), row('b', 'B')],
            new Map([['b', false]]),
        );
        expect(next).toEqual([row('a', 'A edited')]);
    });
});
