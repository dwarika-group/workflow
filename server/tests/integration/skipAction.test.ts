import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { prisma } from 'config/database.config';
import { assignTaskDoer } from 'modules/chainlists/chainlists.service';
import { setStepContinuationJump } from 'modules/pipelines/blueprints/blueprints.model';
import { createScope, createBlueprint, createProject, createRow, pickEmployees, taskStates } from '../fixtures';
import type { StepSpec } from '../fixtures';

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
    await scope.cleanup();
    scope = createScope();
});

const ago = (ms: number) => new Date(Date.now() - ms);

const awaitingDoerChoice = async (label: string, steps: StepSpec[]) => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, label, steps, doer!.id);
    const project = await createProject(scope, blueprint.id, label);
    const row = await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) => (i === 0 ? { planned: ago(4 * HOUR), completed: ago(3 * HOUR) } : {}),
    );
    const [reached] = await taskStates(row.id);
    return { doer: doer!, blueprint, project, row, reachedAt: reached!.completed_at!.getTime() };
};

const skip = (taskId: string, doerId: string) => assignTaskDoer(taskId, { choice: 'SKIP' }, doerId);

describe('Skip Action', () => {
    it('continues to the next step by default, timed from when the skipped step was reached', async () => {
        const { doer, row, reachedAt } = await awaitingDoerChoice('skip next', [{}, { chooseDoer: true }, {}]);

        await skip(row.tasks[1]!.id, doer.id);

        const [, skipped, next] = await taskStates(row.id);
        expect(skipped).toMatchObject({ planned_at: null, completed_at: null });
        expect(skipped!.cancelled_at).not.toBeNull();
        expect(next!.planned_at!.getTime()).toBe(reachedAt + HOUR);
    });

    it('lets the doer of a skipped step pick the next Choose Doer step only when the chain continues', async () => {
        const continued = await awaitingDoerChoice('skip reach', [{}, { chooseDoer: true }, { chooseDoer: true }]);
        await skip(continued.row.tasks[1]!.id, continued.doer.id);
        await assignTaskDoer(
            continued.row.tasks[2]!.id,
            { choice: 'DOER', employee_id: continued.doer.id },
            continued.doer.id,
        );
        const [, , picked] = await taskStates(continued.row.id);
        expect(picked!.planned_at).not.toBeNull();

        const stopped = await awaitingDoerChoice('skip stop', [
            {},
            { chooseDoer: true, skip: 'STOP' },
            { chooseDoer: true },
        ]);
        await skip(stopped.row.tasks[1]!.id, stopped.doer.id);
        const [, skipped, next] = await taskStates(stopped.row.id);
        expect(skipped!.cancelled_at).not.toBeNull();
        expect(next!.planned_at).toBeNull();
        await expect(
            assignTaskDoer(stopped.row.tasks[2]!.id, { choice: 'DOER', employee_id: stopped.doer.id }, stopped.doer.id),
        ).rejects.toMatchObject({
            message: 'Step not reached yet.',
        });
    });

    it('jumps to the Skip Step and leaves the steps in between untouched', async () => {
        const { doer, blueprint, row, reachedAt } = await awaitingDoerChoice('skip jump', [
            {},
            { chooseDoer: true, skip: 'CONTINUE_JUMP' },
            {},
            {},
        ]);
        await setStepContinuationJump(blueprint.steps[1]!.id, 'skip', blueprint.steps[3]!.id);

        await skip(row.tasks[1]!.id, doer.id);

        const [, , between, target] = await taskStates(row.id);
        expect(between!.planned_at).toBeNull();
        expect(target!.planned_at!.getTime()).toBe(reachedAt + HOUR);
    });

    it('sends the entry back on Previous (Purge) with a fresh planned time', async () => {
        const { doer, row } = await awaitingDoerChoice('skip previous', [
            {},
            { chooseDoer: true, skip: 'PREVIOUS_PURGE' },
            {},
        ]);

        const before = Date.now();
        await skip(row.tasks[1]!.id, doer.id);
        const after = Date.now();

        const [previous, current] = await taskStates(row.id);
        expect(previous!.completed_at).toBeNull();
        expect(previous!.planned_at!.getTime()).toBeGreaterThanOrEqual(before + HOUR);
        expect(previous!.planned_at!.getTime()).toBeLessThanOrEqual(after + HOUR);
        expect(current).toMatchObject({ planned_at: null, completed_at: null, cancelled_at: null });
    });

    it('starts the entry over on Restart (Purge)', async () => {
        const { doer, row } = await awaitingDoerChoice('skip restart', [
            {},
            { chooseDoer: true, skip: 'RESTART_PURGE' },
            {},
        ]);

        const before = Date.now();
        await skip(row.tasks[1]!.id, doer.id);

        const [first, chooser, last] = await taskStates(row.id);
        expect(first!.completed_at).toBeNull();
        expect(first!.planned_at!.getTime()).toBeGreaterThanOrEqual(before + HOUR);
        expect(chooser).toMatchObject({ planned_at: null, cancelled_at: null });
        expect(last).toMatchObject({ planned_at: null, cancelled_at: null });
    });

    it('starts a copy on Restart (Duplicate) and leaves this entry skipped', async () => {
        const { doer, blueprint, project, row } = await awaitingDoerChoice('skip duplicate', [
            {},
            { chooseDoer: true, skip: 'RESTART_DUPLICATE' },
            {},
        ]);

        await skip(row.tasks[1]!.id, doer.id);

        const [, skipped, next] = await taskStates(row.id);
        expect(skipped!.cancelled_at).not.toBeNull();
        expect(next!.planned_at).toBeNull();
        const copies = await prisma.chainlistRow.findMany({
            where: { project_id: project.id, blueprint_id: blueprint.id, id: { not: row.id } },
            select: { id: true },
        });
        expect(copies).toHaveLength(1);
        const [copyFirst] = await taskStates(copies[0]!.id);
        expect(copyFirst!.planned_at).not.toBeNull();
    });

    it('is ignored in Async Mode, where a skip always continues', async () => {
        const { doer, row, reachedAt } = await awaitingDoerChoice('skip async', [
            {},
            { chooseDoer: true, async: true, skip: 'STOP' },
            {},
        ]);

        await skip(row.tasks[1]!.id, doer.id);

        const [, , next] = await taskStates(row.id);
        expect(next!.planned_at!.getTime()).toBe(reachedAt + HOUR);
    });
});
