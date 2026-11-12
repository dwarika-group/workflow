import { describe, it, expect } from 'vitest';
import { tempDiscreditId, withCreatedDiscredit } from 'features/performance/layout/Analyze/AnalyzeLayout.model';

const item = (id: string, text: string, points = 5) => ({ id, text, points });

describe('saved discredits replacing their temporary copies', () => {
    it('swaps the matching temporary discredit in place', () => {
        const temp = item(tempDiscreditId(), 'Late', 5);
        const list = [temp, item('old', 'Absent')];
        expect(withCreatedDiscredit(list, item('real', 'Late', 5)).map((d) => d.id)).toEqual(['real', 'old']);
    });

    it('matches by content, so two pending discredits each find their own copy', () => {
        const late = item(tempDiscreditId(), 'Late', 5);
        const absent = item(tempDiscreditId(), 'Absent', 10);
        const afterAbsent = withCreatedDiscredit([absent, late], item('r2', 'Absent', 10));
        expect(withCreatedDiscredit(afterAbsent, item('r1', 'Late', 5)).map((d) => d.id)).toEqual(['r2', 'r1']);
    });

    it('puts a discredit from another device at the top, once', () => {
        const list = [item('old', 'Absent')];
        const once = withCreatedDiscredit(list, item('new', 'Late'));
        expect(once.map((d) => d.id)).toEqual(['new', 'old']);
        expect(withCreatedDiscredit(once, item('new', 'Late'))).toBe(once);
    });
});
