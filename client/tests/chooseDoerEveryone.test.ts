import { describe, it, expect } from 'vitest';
import { getStepCardTraits } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { isEligibleForNewTask } from 'features/chainlists/workspace/series/WorkspaceView.model';
import {
    EVERYONE,
    toDoerChoice,
    pickedEmployee,
    doerPickConfirmMessage,
} from 'features/chainlists/shared/utility/doerChoice';
import type { ChainlistBlueprintData, ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { TaskPoint } from 'features/chainlists/timeline/series/TimelineView.types';
import type { Employee } from 'providers/EmployeeProvider';

const LEAD = 'emp-lead';
const FIRST = 'emp-first';
const SECOND = 'emp-second';
const PLANNED = '2026-01-01T00:00:00Z';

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
        doer_ids: [LEAD],
        ...overrides,
    }) as unknown as ChainlistStep;

const steps = [step(0), step(1, { setting_choose_doer: true, doer_ids: [FIRST, SECOND] })];

const point = (overrides: Partial<TaskPoint> = {}): TaskPoint =>
    ({
        id: `point-${Math.random()}`,
        planned_at: null,
        resolution: null,
        chosen_doer_id: null,
        ...overrides,
    }) as unknown as TaskPoint;

const opened = (chosenDoerId: string | null = null) => [
    { step: steps[0]!, point: point({ planned_at: PLANNED, resolution: 'COMPLETED' }) },
    { step: steps[1]!, point: point({ planned_at: PLANNED, chosen_doer_id: chosenDoerId }) },
];

describe('a Choose Doer step assigned to everyone', () => {
    it('is a normal active card that every doer of the step can answer', () => {
        for (const doer of [FIRST, SECOND]) {
            expect(getStepCardTraits(opened(), 1, doer, false)).toMatchObject({
                variant: 'normal',
                isActive: true,
                canAct: true,
            });
        }
        expect(getStepCardTraits(opened(), 1, LEAD, false).canAct).toBe(false);
    });

    it('stays with the chosen doer alone when one was picked', () => {
        expect(getStepCardTraits(opened(FIRST), 1, FIRST, false).canAct).toBe(true);
        expect(getStepCardTraits(opened(FIRST), 1, SECOND, false).canAct).toBe(false);
    });
});

describe('isEligibleForNewTask', () => {
    const blueprint = { id: 'blueprint', steps } as unknown as ChainlistBlueprintData;

    it('sends a step assigned to everyone to the doers of that step', () => {
        expect(isEligibleForNewTask(blueprint, 'step-1', null, PLANNED, FIRST)).toBe(true);
        expect(isEligibleForNewTask(blueprint, 'step-1', null, PLANNED, SECOND)).toBe(true);
        expect(isEligibleForNewTask(blueprint, 'step-1', null, PLANNED, LEAD)).toBe(false);
    });

    it('sends a step still waiting for a pick to the doers of the step before', () => {
        expect(isEligibleForNewTask(blueprint, 'step-1', null, null, LEAD)).toBe(true);
        expect(isEligibleForNewTask(blueprint, 'step-1', null, null, FIRST)).toBe(false);
    });
});

describe('doer picks', () => {
    const employee = { id: FIRST, name: 'Asha' } as Employee;

    it('turns each pick into its request body', () => {
        expect(toDoerChoice(employee)).toEqual({ choice: 'DOER', employee_id: FIRST });
        expect(toDoerChoice(EVERYONE)).toEqual({ choice: 'EVERYONE' });
        expect(toDoerChoice(null)).toEqual({ choice: 'SKIP' });
    });

    it('asks to confirm each pick', () => {
        expect(doerPickConfirmMessage(employee)).toBe('Do you really want to assign this step to Asha?');
        expect(doerPickConfirmMessage(EVERYONE)).toBe('Do you really want to assign this step to everyone?');
        expect(doerPickConfirmMessage(null)).toBe('Do you really want to skip this step?');
    });

    it('shows only a real employee in the doer picker', () => {
        expect(pickedEmployee(employee)).toBe(employee);
        expect(pickedEmployee(EVERYONE)).toBeNull();
        expect(pickedEmployee(undefined)).toBeNull();
    });
});
