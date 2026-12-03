import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import Module from 'node:module';
import { prisma } from 'config/database.config';
import { stepSettingUpserts } from 'util/settings.util';
import { assignTaskDoer, resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { fetchWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { analyzeEmployee } from 'modules/performance/analyze/analyze.service';
import { createScope, createBlueprint, createEmployee, createProject, createRow } from '../fixtures';
import type { StepSpec } from '../fixtures';

const notifications = vi.hoisted(() => vi.fn(async (_data: { doerIds: string[] }) => undefined));
vi.mock('modules/chainlists/timeline/timeline.notify', () => ({ notifyDoers: notifications }));

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LAZY_PROJECTS_SERVICE = 'modules/pipelines/projects/projects.service';

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;

let scope = createScope();

beforeAll(() => {
    moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
        if (request === LAZY_PROJECTS_SERVICE) {
            return { invalidateProject: async () => undefined, broadcastProjectUpdate: async () => undefined };
        }
        return originalLoad.call(this, request, ...rest);
    };
});

afterAll(() => {
    moduleInternals._load = originalLoad;
});

afterEach(async () => {
    notifications.mockClear();
    await scope.cleanup();
    scope = createScope();
});

const ago = (ms: number) => new Date(Date.now() - ms);
const lastWeek = () => ({ from: ago(7 * 24 * HOUR), to: new Date() });

const awaitingDoerChoice = async (label: string, lastStep: StepSpec = {}) => {
    const lead = await createEmployee(scope, `${label} lead`);
    const first = await createEmployee(scope, `${label} first`);
    const second = await createEmployee(scope, `${label} second`);
    const blueprint = await createBlueprint(
        scope,
        label,
        [{}, { chooseDoer: true, notifyDoers: true, doerIds: [first.id, second.id] }, lastStep],
        lead.id,
    );
    const project = await createProject(scope, blueprint.id, label);
    const row = await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) => (i === 0 ? { planned: ago(4 * HOUR), completed: ago(3 * HOUR) } : {}),
    );
    return { lead, first, second, row, blueprint };
};

const taskState = (taskId: string) =>
    prisma.chainlistRowTask.findUniqueOrThrow({
        where: { id: taskId },
        select: { planned_at: true, completed_at: true, cancelled_at: true, doer_id: true },
    });

const assignEveryone = (taskId: string, employeeId: string) =>
    assignTaskDoer(taskId, { choice: 'EVERYONE' }, employeeId);

describe('Choose Doer: Everyone', () => {
    it('plans the step without choosing a doer', async () => {
        const { lead, row } = await awaitingDoerChoice('everyone plan');
        const reached = await taskState(row.tasks[0]!.id);

        await assignEveryone(row.tasks[1]!.id, lead.id);

        const state = await taskState(row.tasks[1]!.id);
        expect(state).toMatchObject({ doer_id: null, completed_at: null, cancelled_at: null });
        expect(state.planned_at!.getTime()).toBe(reached.completed_at!.getTime() + HOUR);
    });

    it('lets any doer of the step answer it, and nobody else', async () => {
        const { lead, second, row } = await awaitingDoerChoice('everyone answer');
        await assignEveryone(row.tasks[1]!.id, lead.id);

        await expect(resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', lead.id)).rejects.toMatchObject({
            message: 'Not assigned to step.',
        });
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', second.id);

        expect((await taskState(row.tasks[1]!.id)).completed_at).not.toBeNull();
    });

    it('keeps the Workspace chooser open after reassignment and notifies only the selected doers', async () => {
        const { lead, first, second, row, blueprint } = await awaitingDoerChoice('reassign doer');
        const id = row.tasks[1]!.id;
        const choose = (employee_id: string) => assignTaskDoer(id, { choice: 'DOER', employee_id }, lead.id);
        await choose(first.id);
        const original = await taskState(id);
        await choose(second.id);

        expect(await taskState(id)).toMatchObject({ planned_at: original.planned_at, doer_id: second.id });
        const mine = await fetchWorkspaceTasks(blueprint.id, lead.id);
        expect(mine.tasks).toContainEqual(
            expect.objectContaining({ id, can_choose_doer: true, chosen_doer_id: second.id }),
        );
        const previous = await fetchWorkspaceTasks(blueprint.id, first.id);
        expect(previous.tasks.some((task) => task.id === id)).toBe(false);
        const assigned = await fetchWorkspaceTasks(blueprint.id, second.id);
        expect(assigned.tasks.find((task) => task.id === id)).not.toHaveProperty('can_choose_doer');

        await assignEveryone(id, lead.id);
        expect(notifications.mock.calls.map(([message]) => message.doerIds)).toEqual([
            [first.id],
            [second.id],
            expect.arrayContaining([first.id, second.id]),
        ]);

        await resolveTaskSubmission(id, 'COMPLETED', first.id);
        await expect(assignEveryone(id, lead.id)).rejects.toMatchObject({ code: 409 });
        expect((await fetchWorkspaceTasks(blueprint.id, lead.id)).tasks.some((task) => task.id === id)).toBe(false);
    });

    it('keeps active doer choices available when the preceding continuation setting is changed', async () => {
        const { lead, first, row, blueprint } = await awaitingDoerChoice('reached before step edit');
        const id = row.tasks[1]!.id;
        await assignTaskDoer(id, { choice: 'DOER', employee_id: first.id }, lead.id);
        const { planned_at } = await taskState(id);

        const previousStepId = blueprint.steps[0]!.id;
        await prisma.pipelineBlueprintStep.update({
            where: { id: previousStepId },
            data: { settings: { upsert: stepSettingUpserts(previousStepId, { setting_yes_action: 'STOP' }) } },
        });

        await assignEveryone(id, lead.id);
        expect(await taskState(id)).toMatchObject({ planned_at, doer_id: null });
        expect((await fetchWorkspaceTasks(blueprint.id, lead.id)).tasks).toContainEqual(
            expect.objectContaining({ id, can_choose_doer: true, chosen_doer_id: null }),
        );

        await assignTaskDoer(id, { choice: 'SKIP' }, lead.id);
        expect(await taskState(id)).toMatchObject({ planned_at: null, doer_id: null, cancelled_at: expect.any(Date) });
    });

    it('allows the previous doer to skip an assigned step and does not reopen it', async () => {
        const { lead, first, row } = await awaitingDoerChoice('skip assigned');
        const id = row.tasks[1]!.id;
        await assignTaskDoer(id, { choice: 'DOER', employee_id: first.id }, lead.id);
        await expect(assignEveryone(id, first.id)).rejects.toMatchObject({ code: 403 });
        await assignTaskDoer(id, { choice: 'SKIP' }, lead.id);
        expect(await taskState(id)).toMatchObject({ planned_at: null, doer_id: null, cancelled_at: expect.any(Date) });
        expect((await taskState(row.tasks[2]!.id)).planned_at).not.toBeNull();
        await expect(assignEveryone(id, lead.id)).rejects.toMatchObject({ code: 409 });
        expect(notifications).toHaveBeenCalledTimes(1);
    });

    it('scores the step for every doer of the step', async () => {
        const { lead, first, second, row } = await awaitingDoerChoice('everyone score');
        await assignEveryone(row.tasks[1]!.id, lead.id);

        for (const doer of [first, second]) {
            const { received } = await analyzeEmployee(doer.id, lastWeek());
            expect(received).toEqual({ received: 1, completed: 0, delayed: 0, pending: 1, score: -100 });
        }

        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', first.id);

        for (const doer of [first, second]) {
            const { received } = await analyzeEmployee(doer.id, lastWeek());
            expect(received).toMatchObject({ received: 1, pending: 0, score: 0 });
            expect(received.completed + received.delayed).toBe(1);
        }
    });

    it('can only be chosen by a doer of the step before', async () => {
        const { first, row } = await awaitingDoerChoice('everyone access');

        await expect(assignEveryone(row.tasks[1]!.id, first.id)).rejects.toMatchObject({
            message: 'Cannot assign this step.',
        });

        expect((await taskState(row.tasks[1]!.id)).planned_at).toBeNull();
    });

    it('asks for the doer again after a send-back', async () => {
        const { lead, second, row } = await awaitingDoerChoice('everyone purge', { yes: 'PREVIOUS_PURGE' });
        await assignEveryone(row.tasks[1]!.id, lead.id);
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', second.id);

        await resolveTaskSubmission(row.tasks[2]!.id, 'COMPLETED', lead.id);

        expect(await taskState(row.tasks[1]!.id)).toMatchObject({
            planned_at: null,
            completed_at: null,
            cancelled_at: null,
            doer_id: null,
        });
    });
});
