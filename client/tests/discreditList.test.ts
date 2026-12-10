import { describe, expect, it } from 'vitest';
import { tempDiscreditId, withCreatedDiscredit } from 'features/performance/layout/Analyze/AnalyzeLayout.model';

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
