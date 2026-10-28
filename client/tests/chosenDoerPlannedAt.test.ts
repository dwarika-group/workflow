import { describe, it, expect } from 'vitest';
import {
    effectiveStepDuration,
    estimateChosenDoerPlannedAt,
    findTimingReferencePoint,
} from 'features/chainlists/timeline/series/TimelineView.model';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import type { TaskPoint } from 'features/chainlists/timeline/series/TimelineView.types';
import type { OfficeCalendarInput } from 'utils/officeCalendar';

const point = (overrides: Partial<TaskPoint> = {}): TaskPoint => ({
    id: 'p1',
    step_id: 's1',
    blueprint_id: 'b1',
    planned_at: null,
    resolution: null,
    resolved_at: null,
    attachments: [],
    remarks: null,
    chosen_doer_id: null,
    linked_row_id: null,
    link_serial_number: null,
    link_form_data: null,
    ...overrides,
});

const emptyCalendar: OfficeCalendarInput = {
    closedWeekdays: new Set(),
    closedDates: new Set(),
    leaveDates: new Map(),
};

const baseStep = {
    position: 3,
    duration: 30,
    setting_additional_duration: false,
    setting_inherit_time: false,
    setting_examine_timetable: false,
    doer_ids: [] as string[],
};

describe('effectiveStepDuration', () => {
    it('is just the step duration when additional duration is off', () => {
        expect(effectiveStepDuration({ duration: 30, setting_additional_duration: false }, [])).toBe(30);
    });

    it('adds the row duration field when additional duration is on', () => {
        const formData: RowFormField[] = [{ type: 'duration', label: 'Extra', data: '15' }];
        expect(effectiveStepDuration({ duration: 30, setting_additional_duration: true }, formData)).toBe(45);
    });

    it('treats a missing or non-numeric duration field as zero', () => {
        expect(effectiveStepDuration({ duration: 30, setting_additional_duration: true }, [])).toBe(30);
        const bad: RowFormField[] = [{ type: 'duration', label: 'Extra', data: 'not-a-number' }];
        expect(effectiveStepDuration({ duration: 30, setting_additional_duration: true }, bad)).toBe(30);
    });
});

describe('findTimingReferencePoint', () => {
    const steps = [
        { id: 's1', position: 0, setting_utility_mode: false },
        { id: 's2', position: 1, setting_utility_mode: false },
        { id: 's3', position: 2, setting_utility_mode: false },
    ];

    it('picks the highest-position planned point before the target position', () => {
        const points = [
            point({ id: 'a', step_id: 's1', planned_at: '2026-01-01T00:00:00.000Z' }),
            point({ id: 'b', step_id: 's2', planned_at: '2026-01-02T00:00:00.000Z' }),
        ];
        expect(findTimingReferencePoint(points, steps, 2)?.id).toBe('b');
    });

    it('ignores points at or after the target position', () => {
        const points = [
            point({ id: 'a', step_id: 's1', planned_at: '2026-01-01T00:00:00.000Z' }),
            point({ id: 'c', step_id: 's3', planned_at: '2026-01-03T00:00:00.000Z' }),
        ];
        expect(findTimingReferencePoint(points, steps, 2)?.id).toBe('a');
    });

    it('ignores points that were never planned', () => {
        const points = [point({ id: 'b', step_id: 's2', planned_at: null })];
        expect(findTimingReferencePoint(points, steps, 2)).toBeUndefined();
    });

    it('returns undefined when nothing qualifies', () => {
        expect(findTimingReferencePoint([], steps, 2)).toBeUndefined();
    });

    it('looks past utility steps', () => {
        const withUtility = [
            { id: 's1', position: 0, setting_utility_mode: false },
            { id: 's2', position: 1, setting_utility_mode: true },
            { id: 's3', position: 2, setting_utility_mode: false },
        ];
        const points = [
            point({ id: 'a', step_id: 's1', planned_at: '2026-01-01T00:00:00.000Z' }),
            point({ id: 'b', step_id: 's2', planned_at: '2026-01-02T00:00:00.000Z' }),
        ];
        expect(findTimingReferencePoint(points, withUtility, 2)?.id).toBe('a');
    });
});

describe('estimateChosenDoerPlannedAt', () => {
    const steps = [{ id: 's1', position: 0, setting_utility_mode: false }];

    const run = (overrides: {
        step?: Partial<typeof baseStep>;
        points?: TaskPoint[];
        formData?: RowFormField[];
        calendar?: OfficeCalendarInput;
        startTimes?: Record<string, string>;
    }) =>
        estimateChosenDoerPlannedAt({
            step: { ...baseStep, position: 1, ...overrides.step },
            steps,
            points: overrides.points ?? [],
            formData: overrides.formData ?? [],
            calendar: overrides.calendar ?? emptyCalendar,
            getStartTime: (id) => overrides.startTimes?.[id],
        });

    it('adds the duration to the previous point resolved time when not inheriting time', () => {
        const prev = point({
            step_id: 's1',
            resolved_at: '2026-01-01T10:00:00.000Z',
            planned_at: '2026-01-01T09:00:00.000Z',
        });
        expect(run({ points: [prev] })).toBe('2026-01-01T10:30:00.000Z');
    });

    it('adds the duration to the previous point planned time when inheriting time', () => {
        const prev = point({
            step_id: 's1',
            resolved_at: '2026-01-01T10:00:00.000Z',
            planned_at: '2026-01-01T09:00:00.000Z',
        });
        expect(run({ step: { setting_inherit_time: true }, points: [prev] })).toBe('2026-01-01T09:30:00.000Z');
    });

    it('falls back from resolved_at to planned_at when the previous point was never resolved', () => {
        const prev = point({ step_id: 's1', resolved_at: null, planned_at: '2026-01-01T09:00:00.000Z' });
        expect(run({ points: [prev] })).toBe('2026-01-01T09:30:00.000Z');
    });

    it('includes the additional duration from the row form data', () => {
        const prev = point({
            step_id: 's1',
            resolved_at: '2026-01-01T10:00:00.000Z',
            planned_at: '2026-01-01T09:00:00.000Z',
        });
        const formData: RowFormField[] = [{ type: 'duration', label: 'Extra', data: '20' }];
        expect(run({ step: { setting_additional_duration: true }, points: [prev], formData })).toBe(
            '2026-01-01T10:50:00.000Z',
        );
    });

    it('falls back to roughly now when there is no previous point to anchor from', () => {
        const before = Date.now();
        const result = new Date(run({})).getTime();
        expect(result).toBeGreaterThanOrEqual(before + 30 * 60000);
        expect(result).toBeLessThan(before + 30 * 60000 + 2000);
    });

    it('ignores the calendar entirely when examine_timetable is off, even on a closed day', () => {
        const naiveDay = new Date('2026-01-04T06:00:00.000Z');
        const prevAt = new Date(naiveDay.getTime() - 30 * 60000).toISOString();
        const prev = point({ step_id: 's1', resolved_at: prevAt, planned_at: prevAt });
        const calendar: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naiveDay.getUTCDay()]) };
        expect(run({ points: [prev], calendar })).toBe(naiveDay.toISOString());
    });

    it('ignores the calendar when the step has no configured doers', () => {
        const naiveDay = new Date('2026-01-04T06:00:00.000Z');
        const prevAt = new Date(naiveDay.getTime() - 30 * 60000).toISOString();
        const prev = point({ step_id: 's1', resolved_at: prevAt, planned_at: prevAt });
        const calendar: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naiveDay.getUTCDay()]) };
        expect(run({ step: { setting_examine_timetable: true, doer_ids: [] }, points: [prev], calendar })).toBe(
            naiveDay.toISOString(),
        );
    });

    it('does not reschedule when only some (not all) doers are on leave and the office is open', () => {
        const naiveDay = new Date('2026-01-05T06:00:00.000Z');
        const prevAt = new Date(naiveDay.getTime() - 30 * 60000).toISOString();
        const prev = point({ step_id: 's1', resolved_at: prevAt, planned_at: prevAt });
        const calendar: OfficeCalendarInput = {
            ...emptyCalendar,
            leaveDates: new Map([['2026-01-05', new Set(['emp-1'])]]),
        };
        expect(
            run({
                step: { setting_examine_timetable: true, doer_ids: ['emp-1', 'emp-2'] },
                points: [prev],
                calendar,
            }),
        ).toBe(naiveDay.toISOString());
    });

    it('reschedules past a fully-closed weekday, keeping the same time of day when inheriting time', () => {
        const naiveDay = new Date('2026-01-04T06:00:00.000Z');
        const prev = point({ step_id: 's1', planned_at: new Date(naiveDay.getTime() - 30 * 60000).toISOString() });
        const calendar: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naiveDay.getUTCDay()]) };
        const expected = new Date(naiveDay);
        expected.setUTCDate(expected.getUTCDate() + 1);
        expect(
            run({
                step: { setting_inherit_time: true, setting_examine_timetable: true, doer_ids: ['emp-1'] },
                points: [prev],
                calendar,
            }),
        ).toBe(expected.toISOString());
    });

    it('reschedules to the average configured start time of the step doers when not inheriting time', () => {
        const naiveDay = new Date('2026-01-04T06:00:00.000Z');
        const prevAt = new Date(naiveDay.getTime() - 30 * 60000).toISOString();
        const prev = point({ step_id: 's1', resolved_at: prevAt, planned_at: prevAt });
        const calendar: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naiveDay.getUTCDay()]) };
        const rescheduledDay = new Date(naiveDay);
        rescheduledDay.setUTCDate(rescheduledDay.getUTCDate() + 1);
        expect(
            run({
                step: { setting_examine_timetable: true, doer_ids: ['emp-1', 'emp-2'] },
                points: [prev],
                calendar,
                startTimes: { 'emp-1': '09:00', 'emp-2': '10:00' },
            }),
        ).toBe(`${rescheduledDay.toISOString().slice(0, 10)}T04:00:00.000Z`);
    });

    it('falls back to the rescheduled instant when no doer has a configured start time', () => {
        const naiveDay = new Date('2026-01-04T06:00:00.000Z');
        const prevAt = new Date(naiveDay.getTime() - 30 * 60000).toISOString();
        const prev = point({ step_id: 's1', resolved_at: prevAt, planned_at: prevAt });
        const calendar: OfficeCalendarInput = { ...emptyCalendar, closedWeekdays: new Set([naiveDay.getUTCDay()]) };
        const expected = new Date(naiveDay);
        expected.setUTCDate(expected.getUTCDate() + 1);
        expect(
            run({
                step: { setting_examine_timetable: true, doer_ids: ['emp-1'] },
                points: [prev],
                calendar,
            }),
        ).toBe(expected.toISOString());
    });
});
