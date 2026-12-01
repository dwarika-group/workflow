import { describe, it, expect } from 'vitest';
import { getStepCardTraits } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskPoint } from 'features/chainlists/timeline/series/TimelineView.types';

const LEAD = 'emp-lead';
const FIRST = 'emp-first';
const SECOND = 'emp-second';
const THIRD = 'emp-third';
const MIDDLE = 'emp-middle';
const PLANNED = '2026-01-01T00:00:00Z';

const step = (position: number, overrides: Partial<ChainlistStep> = {}): ChainlistStep =>
    ({
        id: `step-${position}`,
        position,
        name: `step ${position}`,
        type: 'STEP',
        setting_async_mode: false,
        setting_utility_mode: false,
        setting_choose_doer: false,
        setting_file_upload: 'DISABLED',
        setting_yes_action: 'CONTINUE_NEXT',
        setting_yes_jump_step_id: null,
        setting_no_action: 'STOP',
        setting_no_jump_step_id: null,
        setting_skip_action: 'CONTINUE_NEXT',
        setting_skip_jump_step_id: null,
        link_blueprint: null,
        doer_ids: [LEAD],
        ...overrides,
    }) as unknown as ChainlistStep;

const point = (overrides: Partial<TaskPoint> = {}): TaskPoint =>
    ({
        id: `point-${Math.random()}`,
        planned_at: null,
        resolution: null,
        chosen_doer_id: null,
        ...overrides,
    }) as unknown as TaskPoint;

const done = (overrides: Partial<TaskPoint> = {}) =>
    point({ planned_at: PLANNED, resolution: 'COMPLETED', ...overrides });

const twoChoices = [
    step(0),
    step(1, { setting_choose_doer: true, doer_ids: [FIRST, SECOND] }),
    step(2, { setting_choose_doer: true, doer_ids: [THIRD, FIRST] }),
];

const chooserCheck = (ordered: { step: ChainlistStep; point: TaskPoint }[], index: number) => (employeeId: string) =>
    getStepCardTraits(ordered, index, employeeId, false).canChooseDoer;

describe('who can choose the doer on the Timeline', () => {
    it('is only the doer who was chosen for the step before, even when they are on this step too', () => {
        const ordered = [
            { step: twoChoices[0]!, point: done() },
            { step: twoChoices[1]!, point: done({ chosen_doer_id: FIRST }) },
            { step: twoChoices[2]!, point: point() },
        ];
        const canChoose = chooserCheck(ordered, 2);

        expect(getStepCardTraits(ordered, 2, FIRST, false).variant).toBe('pendingAssignment');
        expect(canChoose(FIRST)).toBe(true);
        expect(canChoose(SECOND)).toBe(false);
        expect(canChoose(LEAD)).toBe(false);
    });

    it('keeps the chooser for the previous doer until the assigned step is resolved', () => {
        const ordered = [
            { step: twoChoices[0]!, point: done() },
            { step: twoChoices[1]!, point: point({ planned_at: PLANNED, chosen_doer_id: FIRST }) },
        ];

        expect(getStepCardTraits(ordered, 1, LEAD, false)).toMatchObject({
            variant: 'normal',
            canManageDoer: true,
            canChooseDoer: true,
            canAct: false,
        });
        expect(getStepCardTraits(ordered, 1, FIRST, false)).toMatchObject({ canManageDoer: false, canAct: true });
        expect(getStepCardTraits(ordered, 1, LEAD, true)).toMatchObject({ canManageDoer: true, canChooseDoer: false });

        ordered[1]!.point.resolution = 'COMPLETED';
        expect(getStepCardTraits(ordered, 1, LEAD, false).canManageDoer).toBe(false);
    });

    it('is every doer of the step before when nobody was picked for it', () => {
        const ordered = [
            { step: twoChoices[0]!, point: done() },
            { step: twoChoices[1]!, point: done() },
            { step: twoChoices[2]!, point: point() },
        ];
        const canChoose = chooserCheck(ordered, 2);

        expect(canChoose(FIRST)).toBe(true);
        expect(canChoose(SECOND)).toBe(true);
        expect(canChoose(LEAD)).toBe(false);
    });

    it('is whoever skipped the step before, not the people it was offered to', () => {
        const ordered = [
            { step: twoChoices[0]!, point: done() },
            { step: twoChoices[1]!, point: point({ resolution: 'CANCELLED' }) },
            { step: twoChoices[2]!, point: point() },
        ];
        const canChoose = chooserCheck(ordered, 2);

        expect(getStepCardTraits(ordered, 2, LEAD, false).variant).toBe('pendingAssignment');
        expect(canChoose(LEAD)).toBe(true);
        expect(canChoose(FIRST)).toBe(false);
        expect(canChoose(SECOND)).toBe(false);
    });

    it('is the doer of the step that jumped here, and the steps jumped over show as skipped', () => {
        const steps = [
            step(0, { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: 'step-2' }),
            step(1, { doer_ids: [MIDDLE] }),
            step(2, { setting_choose_doer: true, doer_ids: [THIRD] }),
        ];
        const ordered = [
            { step: steps[0]!, point: done() },
            { step: steps[1]!, point: point() },
            { step: steps[2]!, point: point() },
        ];
        const canChoose = chooserCheck(ordered, 2);

        expect(getStepCardTraits(ordered, 2, LEAD, false).variant).toBe('pendingAssignment');
        expect(getStepCardTraits(ordered, 1, LEAD, false).variant).toBe('skipped');
        expect(canChoose(LEAD)).toBe(true);
        expect(canChoose(MIDDLE)).toBe(false);
    });

    it('is nobody while the step is being swapped', () => {
        const ordered = [
            { step: twoChoices[0]!, point: done() },
            { step: twoChoices[1]!, point: done({ chosen_doer_id: FIRST }) },
            { step: twoChoices[2]!, point: point() },
        ];

        expect(getStepCardTraits(ordered, 2, FIRST, true).canChooseDoer).toBe(false);
    });
});
