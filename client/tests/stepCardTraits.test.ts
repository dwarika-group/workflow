import { describe, it, expect } from 'vitest';
import {
    getStepCardTraits,
    getCardWidth,
    getStartCardFieldsWidth,
    getRowStartCardWidth,
    getRowsStartCardFieldsWidth,
    isCardWriteLocked,
    getLinkedRowProgress,
    wasPreviousStepContinued,
    REMARKS_PREVIEW_WIDTH,
    TIMESTAMP_COLUMN_WIDTH,
    START_CARD_FIELDS_MAX_WIDTH,
    START_CARD_ACTION_WIDTH,
    DOER_CHOICE_WIDTH,
    DOER_FIELD_WIDTH,
    actionIconBoxSx,
} from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { RowFormField, PointResolution } from 'features/chainlists/shared/series/Task.types';
import type { TaskPoint, TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';

const DOER = 'emp-1';

const step = (position: number, overrides: Partial<ChainlistStep> = {}): ChainlistStep =>
    ({
        id: `step-${position}`,
        position,
        name: `step ${position}`,
        type: 'STEP',
        setting_async_mode: false,
        setting_choose_doer: false,
        setting_file_upload: 'DISABLED',
        setting_yes_action: 'CONTINUE_NEXT',
        setting_yes_jump_step_id: null,
        setting_no_action: 'STOP',
        setting_no_jump_step_id: null,
        link_blueprint: null,
        doer_ids: [DOER],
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

const active = () => point({ planned_at: '2026-01-01T00:00:00Z' });
const resolved = (resolution: PointResolution) => point({ planned_at: '2026-01-01T00:00:00Z', resolution });

describe('wasPreviousStepContinued', () => {
    it('is false with no previous step', () => {
        expect(wasPreviousStepContinued(undefined, undefined)).toBe(false);
    });

    it('is true for an async step regardless of resolution', () => {
        expect(wasPreviousStepContinued(step(0, { setting_async_mode: true }), active())).toBe(true);
    });

    it('follows the yes/no action of the previous step', () => {
        expect(wasPreviousStepContinued(step(0, { setting_yes_action: 'CONTINUE_NEXT' }), resolved('COMPLETED'))).toBe(
            true,
        );
        expect(wasPreviousStepContinued(step(0, { setting_yes_action: 'STOP' }), resolved('COMPLETED'))).toBe(false);
        expect(wasPreviousStepContinued(step(0, { setting_no_action: 'CONTINUE_NEXT' }), resolved('CANCELLED'))).toBe(
            true,
        );
        expect(wasPreviousStepContinued(step(0, { setting_no_action: 'STOP' }), resolved('CANCELLED'))).toBe(false);
    });

    it('is false for an unresolved non-async step', () => {
        expect(wasPreviousStepContinued(step(0), active())).toBe(false);
    });
});

describe('getStepCardTraits', () => {
    it('marks a planned, unresolved step active and actionable for its doer', () => {
        const ordered = [{ step: step(0), point: active() }];
        const traits = getStepCardTraits(ordered, 0, DOER, false);
        expect(traits).toMatchObject({ variant: 'normal', isActive: true, canAct: true });
    });

    it('marks an unplanned step as future and not active', () => {
        const ordered = [{ step: step(0), point: point() }];
        expect(getStepCardTraits(ordered, 0, DOER, false)).toMatchObject({ variant: 'future', isActive: false });
    });

    it('is not active once resolved', () => {
        const ordered = [{ step: step(0), point: resolved('COMPLETED') }];
        expect(getStepCardTraits(ordered, 0, DOER, false).isActive).toBe(false);
    });

    it('refuses action to a non-doer, and to a pending step swap', () => {
        const ordered = [{ step: step(0), point: active() }];
        expect(getStepCardTraits(ordered, 0, 'someone-else', false).canAct).toBe(false);
        expect(getStepCardTraits(ordered, 0, DOER, true).canAct).toBe(false);
        expect(getStepCardTraits(ordered, 0, null, false).canAct).toBe(false);
    });

    it('honours chosen_doer_id over the step doer list', () => {
        const ordered = [{ step: step(0), point: point({ planned_at: 'x', chosen_doer_id: 'other' }) }];
        expect(getStepCardTraits(ordered, 0, DOER, false).canAct).toBe(false);
        expect(getStepCardTraits(ordered, 0, 'other', false).canAct).toBe(true);
    });

    it('renders a LINK step as a link card', () => {
        const ordered = [{ step: step(0, { type: 'LINK' }), point: active() }];
        expect(getStepCardTraits(ordered, 0, DOER, false).variant).toBe('link');
    });

    it('marks a cancelled choose-doer step as skipped', () => {
        const ordered = [{ step: step(0, { setting_choose_doer: true }), point: point({ resolution: 'CANCELLED' }) }];
        expect(getStepCardTraits(ordered, 0, DOER, false).variant).toBe('skipped');
    });

    it('offers assignment on a choose-doer step once the previous step continued', () => {
        const ordered = [
            { step: step(0, { setting_yes_action: 'CONTINUE_NEXT' }), point: resolved('COMPLETED') },
            { step: step(1, { setting_choose_doer: true }), point: point() },
        ];
        const traits = getStepCardTraits(ordered, 1, DOER, false);
        expect(traits.variant).toBe('pendingAssignment');
        expect(traits.canChooseDoer).toBe(true);
    });

    it('marks steps jumped over as skipped', () => {
        const ordered = [
            {
                step: step(0, { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: 'step-2' }),
                point: resolved('COMPLETED'),
            },
            { step: step(1), point: point() },
            { step: step(2), point: active() },
        ];
        expect(getStepCardTraits(ordered, 1, DOER, false).variant).toBe('skipped');
        expect(getStepCardTraits(ordered, 2, DOER, false).variant).toBe('normal');
    });

    it('a purge-reset row reads as active-but-unresolved, identical to a never-started one', () => {
        const asyncStep = (p: number) => step(p, { setting_async_mode: true });
        const freshlyPlanned = [
            { step: asyncStep(0), point: active() },
            { step: asyncStep(1), point: active() },
        ];
        const afterPurge = [
            { step: asyncStep(0), point: active() },
            { step: asyncStep(1), point: active() },
        ];
        expect(getStepCardTraits(afterPurge, 1, DOER, false)).toEqual(
            getStepCardTraits(freshlyPlanned, 1, DOER, false),
        );
    });
});

describe('isCardWriteLocked', () => {
    const s = { id: 'step-1' };
    const p = { id: 'point-1' };

    it('is unlocked when neither set contains the card', () => {
        expect(isCardWriteLocked(s, p, undefined, undefined)).toBe(false);
        expect(isCardWriteLocked(s, p, new Set(['other-step']), new Set(['other-point']))).toBe(false);
    });

    it('locks when the step is mid step-swap', () => {
        expect(isCardWriteLocked(s, p, new Set(['step-1']), undefined)).toBe(true);
    });

    it('locks when the point has an unconfirmed doer choice, even if the step id is not pending', () => {
        expect(isCardWriteLocked(s, p, undefined, new Set(['point-1']))).toBe(true);
    });

    it('feeding it into getStepCardTraits disables acting on the card while a doer choice is unconfirmed', () => {
        const ordered = [{ step: step(0), point: active() }];
        const locked = isCardWriteLocked(
            { id: 'step-0' },
            { id: ordered[0]!.point.id },
            undefined,
            new Set([ordered[0]!.point.id]),
        );
        expect(locked).toBe(true);
        expect(getStepCardTraits(ordered, 0, DOER, locked).canAct).toBe(false);
    });
});

describe('getStartCardFieldsWidth', () => {
    it('stays at the normal width at and below the 3-header threshold', () => {
        expect(getStartCardFieldsWidth(1)).toBe(REMARKS_PREVIEW_WIDTH);
        expect(getStartCardFieldsWidth(3)).toBe(REMARKS_PREVIEW_WIDTH);
    });

    it('doubles to the expanded max width once there are more than 3 headers', () => {
        expect(getStartCardFieldsWidth(4)).toBe(START_CARD_FIELDS_MAX_WIDTH);
        expect(getStartCardFieldsWidth(4)).toBe(REMARKS_PREVIEW_WIDTH * 2);
        expect(getStartCardFieldsWidth(10)).toBe(START_CARD_FIELDS_MAX_WIDTH);
    });
});

const field = (label: string): RowFormField => ({ type: 'text', label, data: 'x' });

describe('getRowsStartCardFieldsWidth', () => {
    it('is the normal width with no rows, or when every row has 3 headers or fewer', () => {
        expect(getRowsStartCardFieldsWidth([])).toBe(REMARKS_PREVIEW_WIDTH);
        expect(getRowsStartCardFieldsWidth([{ form_data: [field('Vendor'), field('Amount')] }])).toBe(
            REMARKS_PREVIEW_WIDTH,
        );
    });

    it('expands for every row once any single row needs more than 3 headers', () => {
        const rows = [
            { form_data: [field('Vendor')] },
            { form_data: [field('Vendor'), field('Amount'), field('PO'), field('Notes')] },
        ];
        expect(getRowsStartCardFieldsWidth(rows)).toBe(START_CARD_FIELDS_MAX_WIDTH);
    });
});

describe('getRowStartCardWidth', () => {
    const BORDERS = 2;
    const PADDING_LEFT = 6;
    const PADDING_RIGHT = 12;
    const SERIAL_GAP = 6;
    const GAP = 12;
    const ICON_BOX = 56;

    it('grows the total card width by exactly the difference in fields width', () => {
        for (const canRemoveRows of [true, false]) {
            const narrow = getRowStartCardWidth(REMARKS_PREVIEW_WIDTH, canRemoveRows);
            const wide = getRowStartCardWidth(START_CARD_FIELDS_MAX_WIDTH, canRemoveRows);
            expect(wide - narrow).toBe(START_CARD_FIELDS_MAX_WIDTH - REMARKS_PREVIEW_WIDTH);
        }
    });

    it('leaves out the Remove button and its gap when rows cannot be removed', () => {
        const withRemove = getRowStartCardWidth(REMARKS_PREVIEW_WIDTH, true);
        const withoutRemove = getRowStartCardWidth(REMARKS_PREVIEW_WIDTH, false);
        expect(withRemove - withoutRemove).toBe(ICON_BOX + GAP);
    });

    it('fits the serial, the fields and the buttons exactly inside the border and padding', () => {
        const frame = BORDERS + PADDING_LEFT + PADDING_RIGHT;
        const content = START_CARD_ACTION_WIDTH + SERIAL_GAP + REMARKS_PREVIEW_WIDTH + GAP;
        expect(getRowStartCardWidth(REMARKS_PREVIEW_WIDTH, true)).toBe(frame + content + ICON_BOX + GAP + ICON_BOX);
        expect(getRowStartCardWidth(REMARKS_PREVIEW_WIDTH, false)).toBe(frame + content + ICON_BOX);
    });
});

describe('getLinkedRowProgress', () => {
    it('counts a skipped step and a completed step, and excludes utility steps', () => {
        const steps = [
            step(0, { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: 'step-2' }),
            step(1),
            step(2),
            step(3, { setting_utility_mode: true }),
        ];
        const points = [
            { ...resolved('COMPLETED'), step_id: 'step-0' },
            point({ step_id: 'step-1' }),
            { ...active(), step_id: 'step-2' },
            { ...active(), step_id: 'step-3' },
        ];
        const row = { points } as TaskRow;
        expect(getLinkedRowProgress(steps, row)).toEqual({ done: 2, total: 3 });
        points[2] = { ...resolved('COMPLETED'), step_id: 'step-2' };
        expect(getLinkedRowProgress(steps, row)).toEqual({ done: 3, total: 3 });
    });
});

describe('utility steps', () => {
    const utility = (position: number) =>
        step(position, { setting_utility_mode: true, setting_async_mode: true, doer_ids: ['emp-2'] });

    it('are skipped when finding the step that may assign a Choose Doer step', () => {
        const orderedPoints = [
            { step: step(0), point: resolved('COMPLETED') },
            { step: utility(1), point: resolved('COMPLETED') },
            { step: step(2, { setting_choose_doer: true }), point: point() },
        ];

        expect(getStepCardTraits(orderedPoints, 2, DOER, false)).toMatchObject({
            variant: 'pendingAssignment',
            canChooseDoer: true,
        });
        expect(getStepCardTraits(orderedPoints, 2, 'emp-2', false).canChooseDoer).toBe(false);
    });

    it('make a card narrower than a regular step with the same extras because it has no Status field', () => {
        const extras = { setting_remarks: true, setting_file_upload: 'OPTIONAL' } as const;
        const base = { type: 'STEP', setting_choose_doer: false, setting_record_location: false, ...extras };

        expect(getCardWidth({ ...base, setting_utility_mode: true })).toBeLessThan(getCardWidth(base));
    });

    it('reserve a timestamp-column-wide gap in place of the remarks box when remarks are off', () => {
        const base = {
            type: 'STEP',
            setting_choose_doer: false,
            setting_record_location: false,
            setting_utility_mode: true,
            setting_file_upload: 'OPTIONAL',
        } as const;

        expect(
            getCardWidth({ ...base, setting_remarks: true }) - getCardWidth({ ...base, setting_remarks: false }),
        ).toBe(REMARKS_PREVIEW_WIDTH - TIMESTAMP_COLUMN_WIDTH);
    });
});

describe('getCardWidth', () => {
    const BORDERS = 2;
    const PADDING = 12;
    const GAP = 12;
    const ICON_BOX = 56;
    const STATUS = 112;
    const frame = BORDERS + PADDING * 2;
    const base = {
        type: 'STEP',
        setting_file_upload: 'DISABLED',
        setting_choose_doer: false,
        setting_remarks: false,
        setting_record_location: false,
    } as const;

    it('fits every step card variant exactly between its padding and its border', () => {
        expect(getCardWidth(base)).toBe(frame + TIMESTAMP_COLUMN_WIDTH + GAP + STATUS);
        expect(getCardWidth({ ...base, setting_choose_doer: true })).toBe(
            frame + TIMESTAMP_COLUMN_WIDTH + GAP + DOER_CHOICE_WIDTH + GAP + STATUS,
        );
        expect(DOER_FIELD_WIDTH).toBe(2 * STATUS);
        expect(DOER_CHOICE_WIDTH).toBe(DOER_FIELD_WIDTH + 2 * (actionIconBoxSx.width + GAP));
        expect(getCardWidth({ ...base, setting_record_location: true })).toBe(
            frame + TIMESTAMP_COLUMN_WIDTH + GAP + ICON_BOX + GAP + STATUS,
        );
        expect(getCardWidth({ ...base, setting_file_upload: 'OPTIONAL', setting_remarks: true })).toBe(
            frame +
                TIMESTAMP_COLUMN_WIDTH +
                GAP +
                REMARKS_PREVIEW_WIDTH +
                GAP +
                ICON_BOX +
                GAP +
                ICON_BOX +
                GAP +
                STATUS,
        );
        expect(
            getCardWidth({
                ...base,
                setting_utility_mode: true,
                setting_file_upload: 'OPTIONAL',
                setting_remarks: true,
            }),
        ).toBe(frame + REMARKS_PREVIEW_WIDTH + GAP + ICON_BOX + GAP + ICON_BOX);
        expect(getCardWidth({ ...base, type: 'LINK' })).toBe(
            BORDERS + GAP / 2 + START_CARD_ACTION_WIDTH + GAP / 2 + REMARKS_PREVIEW_WIDTH + GAP / 2,
        );
    });
});
