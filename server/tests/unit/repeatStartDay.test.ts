import { describe, expect, it } from 'vitest';
import { REPEAT_START_DAY_MESSAGE, isAllowedRepeatStart } from 'util/repeating.util';
import { iCreate as iBroadcastCreate } from 'modules/broadcasts/broadcasts.validation';
import { iCreate as iChecklistCreate } from 'modules/checklists/checklists.validation';
import { iRepeatingCreate } from 'modules/pipelines/repeating/repeating.validation';

const ID = 'cjld2cjxh0000qzrmn831i7rn';
const at = (day: number) => `2099-10-${String(day).padStart(2, '0')}T06:30:00.000Z`;
const messages = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
    result.error?.issues.map((i) => i.message) ?? [];

describe('isAllowedRepeatStart', () => {
    it('allows the 1st to the 28th', () => {
        for (const day of [1, 14, 28]) expect(isAllowedRepeatStart(at(day))).toBe(true);
    });

    it('rejects the 29th, 30th and 31st', () => {
        for (const day of [29, 30, 31]) expect(isAllowedRepeatStart(at(day))).toBe(false);
    });
});

describe('broadcast repeat start day', () => {
    const body = (day: number, frequency?: string) => ({
        message: 'x'.repeat(60),
        scheduled_at: at(day),
        ...(frequency ? { frequency } : {}),
    });

    it('rejects a repeating broadcast that starts on the 29th to 31st', () => {
        for (const day of [29, 30, 31]) {
            const result = iBroadcastCreate.schema.safeParse(body(day, 'MONTHLY'));
            expect(result.success).toBe(false);
            expect(messages(result)).toContain(REPEAT_START_DAY_MESSAGE);
        }
    });

    it('rejects it for every frequency, not only monthly ones', () => {
        expect(iBroadcastCreate.schema.safeParse(body(30, 'DAILY')).success).toBe(false);
        expect(iBroadcastCreate.schema.safeParse(body(30, 'WEEKLY')).success).toBe(false);
    });

    it('accepts a repeating broadcast starting on the 28th or earlier', () => {
        expect(iBroadcastCreate.schema.safeParse(body(28, 'MONTHLY')).success).toBe(true);
        expect(iBroadcastCreate.schema.safeParse(body(1, 'ANNUALLY')).success).toBe(true);
    });

    it('still lets a one-off scheduled broadcast use any day', () => {
        expect(iBroadcastCreate.schema.safeParse(body(31)).success).toBe(true);
    });
});

describe('checklist repeat start day', () => {
    const item = (day: number, frequency?: string) => ({
        name: 'Submit the weekly report',
        doer_id: ID,
        planned_at: at(day),
        ...(frequency ? { frequency } : {}),
    });

    it('rejects a repeating task that starts on the 29th to 31st', () => {
        for (const day of [29, 30, 31]) {
            const result = iChecklistCreate.schema.safeParse([item(day, 'MONTHLY')]);
            expect(result.success).toBe(false);
            expect(messages(result)).toContain(REPEAT_START_DAY_MESSAGE);
        }
    });

    it('accepts a repeating task starting on the 28th or earlier', () => {
        expect(iChecklistCreate.schema.safeParse([item(28, 'QUARTERLY')]).success).toBe(true);
    });

    it('still lets a one-off task use any day', () => {
        expect(iChecklistCreate.schema.safeParse([item(31)]).success).toBe(true);
    });

    it('rejects the whole submission if any repeating row starts on a restricted day', () => {
        expect(iChecklistCreate.schema.safeParse([item(10, 'DAILY'), item(30, 'DAILY')]).success).toBe(false);
    });
});

describe('pipelines repeating rule start day', () => {
    const rule = (day: number, frequency = 'MONTHLY') => ({
        project_id: ID,
        name: 'Monthly site report',
        frequency,
        starts_at: at(day),
    });

    it('rejects a start on the 29th to 31st for any frequency', () => {
        for (const day of [29, 30, 31]) {
            const result = iRepeatingCreate.schema.safeParse(rule(day));
            expect(result.success).toBe(false);
            expect(messages(result)).toContain(REPEAT_START_DAY_MESSAGE);
        }
        expect(iRepeatingCreate.schema.safeParse(rule(31, 'WEEKLY')).success).toBe(false);
    });

    it('accepts a start on the 28th or earlier', () => {
        expect(iRepeatingCreate.schema.safeParse(rule(28)).success).toBe(true);
        expect(iRepeatingCreate.schema.safeParse(rule(1, 'DAILY')).success).toBe(true);
    });
});
