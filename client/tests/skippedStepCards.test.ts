import { describe, it, expect } from 'vitest';
import { getStepCardTraits } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskPoint } from 'features/chainlists/timeline/series/TimelineView.types';

const ME = 'employee-1';
const ROW_CREATED = '2026-11-01T04:00:00.000Z';
const ORIGINAL = '2026-10-27T00:00:00.000Z';
const ADDED_LATER = '2026-11-06T09:00:00.000Z';

const step = (position: number, overrides: Partial<ChainlistStep> = {}): ChainlistStep => ({
    id: `s${position}`,
    position,
    name: `Step number ${position + 1}`,
    color: null,
    type: 'STEP',
    duration: 60,
    setting_async_mode: false,
    setting_inherit_time: false,
    setting_examine_timetable: false,
    setting_notify_doers: false,
    setting_choose_doer: false,
    setting_file_upload: 'DISABLED',
    setting_remarks: false,
    setting_form_submit: false,
    form_links: [],
    setting_record_location: false,
    setting_additional_duration: false,
    setting_utility_mode: false,
    setting_independent_form: false,
    setting_forward_uploads: false,
    setting_computed_columns: false,
    formula_data: [],
    setting_yes_action: 'CONTINUE_NEXT',
    setting_yes_jump_step_id: null,
    setting_no_action: 'STOP',
    setting_no_jump_step_id: null,
    setting_skip_action: 'CONTINUE_NEXT',
    setting_skip_jump_step_id: null,
    link_blueprint: null,
    doer_ids: [ME],
    created_at: ORIGINAL,
    updated_at: ORIGINAL,
    ...overrides,
});

const point = (position: number, overrides: Partial<TaskPoint> = {}): TaskPoint => ({
    id: `p${position}`,
    step_id: `s${position}`,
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

const DONE = {
    planned_at: '2026-11-02T04:00:00.000Z',
    resolution: 'COMPLETED',
    resolved_at: '2026-11-03T05:00:00.000Z',
} as const;
const ACTIVE = { planned_at: '2026-11-02T04:00:00.000Z' } as const;
const STOPPED = { ...DONE, resolution: 'CANCELLED' } as const;
const EMPTY = {} as const;
const LATER = { created_at: ADDED_LATER } as const;

const variants = (cards: [Partial<ChainlistStep>, Partial<TaskPoint>][]) => {
    const ordered = cards.map(([s, p], i) => ({ step: step(i, s), point: point(i, p) }));
    return ordered.map((_, index) => getStepCardTraits(ordered, index, ME, false, ROW_CREATED).variant);
};

describe('skip cards', () => {
    it('shows steps a jump went past as skipped', () => {
        expect(
            variants([
                [{ setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: 's2' }, DONE],
                [{}, EMPTY],
                [{}, ACTIVE],
            ]),
        ).toEqual(['normal', 'skipped', 'normal']);
    });

    it('shows a Choose Doer step that was skipped as skipped', () => {
        expect(
            variants([
                [{}, DONE],
                [{ setting_choose_doer: true }, { resolution: 'CANCELLED', resolved_at: DONE.resolved_at }],
                [{}, ACTIVE],
            ]),
        ).toEqual(['normal', 'skipped', 'normal']);
    });

    it('shows steps added after the row finished as skipped', () => {
        expect(
            variants([
                [{}, DONE],
                [{}, DONE],
                [LATER, EMPTY],
                [LATER, EMPTY],
            ]),
        ).toEqual(['normal', 'normal', 'skipped', 'skipped']);
    });

    it('shows a step added between steps the row already passed as skipped', () => {
        expect(
            variants([
                [{}, DONE],
                [LATER, EMPTY],
                [{}, ACTIVE],
            ]),
        ).toEqual(['normal', 'skipped', 'normal']);
    });

    it('shows a new first step as skipped on rows created before it', () => {
        expect(
            variants([
                [LATER, EMPTY],
                [{}, ACTIVE],
            ]),
        ).toEqual(['skipped', 'normal']);
    });

    it('does not offer a doer pick on a Choose Doer step added after the row finished', () => {
        expect(
            variants([
                [{}, DONE],
                [{ ...LATER, setting_choose_doer: true }, EMPTY],
            ]),
        ).toEqual(['normal', 'skipped']);
    });
});

describe('empty cards that stay empty', () => {
    it('keeps steps ahead of a row still in progress empty, even when added later', () => {
        expect(
            variants([
                [{}, DONE],
                [{}, ACTIVE],
                [{}, EMPTY],
                [LATER, EMPTY],
            ]),
        ).toEqual(['normal', 'normal', 'future', 'future']);
    });

    it('keeps the original steps after a No or Stop empty, but skips steps added afterwards', () => {
        expect(
            variants([
                [{}, STOPPED],
                [{}, EMPTY],
                [LATER, EMPTY],
            ]),
        ).toEqual(['normal', 'future', 'skipped']);
    });

    it('keeps a Choose Doer pick open when the step existed before the hand-off', () => {
        expect(
            variants([
                [{}, DONE],
                [{ setting_choose_doer: true }, EMPTY],
            ]),
        ).toEqual(['normal', 'pendingAssignment']);
    });
});
