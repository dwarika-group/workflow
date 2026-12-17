import { describe, it, expect } from 'vitest';
import { getStepCardTraits } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskPoint } from 'features/chainlists/timeline/series/TimelineView.types';

const ME = 'employee-1';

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
    created_at: '2026-10-27T00:00:00.000Z',
    updated_at: '2026-10-27T00:00:00.000Z',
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
    planned_at: '2026-10-27T04:00:00.000Z',
    resolution: 'COMPLETED',
    resolved_at: '2026-10-27T05:00:00.000Z',
} as const;
const SKIPPED = { resolution: 'CANCELLED', resolved_at: '2026-10-27T05:30:00.000Z' } as const;

const variants = (
    skipped: Partial<ChainlistStep>,
    later: Partial<ChainlistStep>[] = [{ setting_choose_doer: true }],
) => {
    const steps = [step(0), step(1, { setting_choose_doer: true, ...skipped }), ...later.map((o, i) => step(i + 2, o))];
    const points = [point(0, DONE), point(1, SKIPPED), ...later.map((_, i) => point(i + 2))];
    const ordered = steps.map((s, i) => ({ step: s, point: points[i]! }));
    return ordered.map((_, index) => getStepCardTraits(ordered, index, ME, false).variant);
};

describe('Timeline cards after a skipped Choose Doer step', () => {
    it('offers the next pick when the Skip Action continues to the next step', () => {
        expect(variants({})).toEqual(['normal', 'skipped', 'pendingAssignment']);
    });

    it('leaves the next step waiting when the Skip Action does not continue', () => {
        for (const action of ['STOP', 'RESTART_DUPLICATE', 'PREVIOUS_PURGE', 'RESTART_PURGE'] as const) {
            expect(variants({ setting_skip_action: action })).toEqual(['normal', 'skipped', 'future']);
        }
    });

    it('always continues in Async Mode', () => {
        expect(variants({ setting_async_mode: true, setting_skip_action: 'STOP' })).toEqual([
            'normal',
            'skipped',
            'pendingAssignment',
        ]);
    });

    it('shows the steps a Skip Step jump passed over as skipped, using the skip jump rather than the No jump', () => {
        const later = [{}, {}];
        const steps = [
            step(0),
            step(1, {
                setting_choose_doer: true,
                setting_skip_action: 'CONTINUE_JUMP',
                setting_skip_jump_step_id: 's3',
                setting_no_action: 'CONTINUE_JUMP',
                setting_no_jump_step_id: 's2',
            }),
            ...later.map((o, i) => step(i + 2, o)),
        ];
        const points = [
            point(0, DONE),
            point(1, SKIPPED),
            point(2),
            point(3, { planned_at: '2026-10-27T06:00:00.000Z' }),
        ];
        const ordered = steps.map((s, i) => ({ step: s, point: points[i]! }));
        expect(ordered.map((_, index) => getStepCardTraits(ordered, index, ME, false).variant)).toEqual([
            'normal',
            'skipped',
            'skipped',
            'normal',
        ]);
    });
});
