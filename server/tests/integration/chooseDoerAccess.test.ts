import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { assignTaskDoer, resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { fetchWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { setStepContinuationJump } from 'modules/pipelines/blueprints/blueprints.model';
import { createScope, createBlueprint, createEmployee, createProject, createRow } from '../fixtures';
import type { StepSpec } from '../fixtures';

const HOUR = 60 * 60_000;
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

const startChain = async (label: string, steps: (ids: Record<string, string>) => StepSpec[]) => {
    const ids: Record<string, string> = {};
    for (const role of ['lead', 'first', 'second', 'third', 'middle']) {
        ids[role] = (await createEmployee(scope, `${label} ${role}`)).id;
    }
    const blueprint = await createBlueprint(scope, label, steps(ids), ids.lead!);
    const project = await createProject(scope, blueprint.id, label);
    const row = await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) => (i === 0 ? { planned: ago(4 * HOUR), completed: ago(3 * HOUR) } : {}),
    );
    return { ids, blueprint, row };
};

const twoChoices = (ids: Record<string, string>): StepSpec[] => [
    {},
    { chooseDoer: true, doerIds: [ids.first!, ids.second!] },
    { chooseDoer: true, doerIds: [ids.third!, ids.first!] },
];

const choose = (taskId: string, doerId: string, chooserId: string) =>
    assignTaskDoer(taskId, { choice: 'DOER', employee_id: doerId }, chooserId);

const offersChoiceTo = async (blueprintId: string, employeeId: string, taskId: string) =>
    (await fetchWorkspaceTasks(blueprintId, employeeId)).tasks.some((t) => t.id === taskId);

const REFUSED = { message: 'Cannot assign this step.' };

describe('who can choose the doer of a Choose Doer step', () => {
    it('is only the doer who was chosen for the step before, even when they are on this step too', async () => {
        const { ids, blueprint, row } = await startChain('choice chosen', twoChoices);
        await choose(row.tasks[1]!.id, ids.first!, ids.lead!);
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', ids.first!);

        await expect(choose(row.tasks[2]!.id, ids.third!, ids.second!)).rejects.toMatchObject(REFUSED);
        await expect(choose(row.tasks[2]!.id, ids.third!, ids.lead!)).rejects.toMatchObject(REFUSED);
        expect(await offersChoiceTo(blueprint.id, ids.second!, row.tasks[2]!.id)).toBe(false);
        expect(await offersChoiceTo(blueprint.id, ids.first!, row.tasks[2]!.id)).toBe(true);

        await choose(row.tasks[2]!.id, ids.first!, ids.first!);
    });

    it('is every doer of the step before when nobody was picked for it', async () => {
        const { ids, blueprint, row } = await startChain('choice distributed', twoChoices);
        await assignTaskDoer(row.tasks[1]!.id, { choice: 'EVERYONE' }, ids.lead!);
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', ids.second!);

        expect(await offersChoiceTo(blueprint.id, ids.first!, row.tasks[2]!.id)).toBe(true);
        expect(await offersChoiceTo(blueprint.id, ids.second!, row.tasks[2]!.id)).toBe(true);
        await expect(choose(row.tasks[2]!.id, ids.third!, ids.lead!)).rejects.toMatchObject(REFUSED);

        await choose(row.tasks[2]!.id, ids.third!, ids.first!);
    });

    it('is whoever skipped the step before, not the people it was offered to', async () => {
        const { ids, blueprint, row } = await startChain('choice skipped', twoChoices);
        await assignTaskDoer(row.tasks[1]!.id, { choice: 'SKIP' }, ids.lead!);

        await expect(choose(row.tasks[2]!.id, ids.third!, ids.first!)).rejects.toMatchObject(REFUSED);
        await expect(choose(row.tasks[2]!.id, ids.third!, ids.second!)).rejects.toMatchObject(REFUSED);
        expect(await offersChoiceTo(blueprint.id, ids.first!, row.tasks[2]!.id)).toBe(false);
        expect(await offersChoiceTo(blueprint.id, ids.lead!, row.tasks[2]!.id)).toBe(true);

        await choose(row.tasks[2]!.id, ids.third!, ids.lead!);
    });

    it('is the doer of the step that jumped here, not the doer of the step it jumped over', async () => {
        const { ids, blueprint, row } = await startChain('choice jump', (roles) => [
            { yes: 'CONTINUE_JUMP' },
            { doerId: roles.middle! },
            { chooseDoer: true, doerIds: [roles.third!] },
        ]);
        await setStepContinuationJump(blueprint.steps[0]!.id, 'yes', blueprint.steps[2]!.id);

        await expect(choose(row.tasks[2]!.id, ids.third!, ids.middle!)).rejects.toMatchObject(REFUSED);
        expect(await offersChoiceTo(blueprint.id, ids.middle!, row.tasks[2]!.id)).toBe(false);
        expect(await offersChoiceTo(blueprint.id, ids.lead!, row.tasks[2]!.id)).toBe(true);

        await choose(row.tasks[2]!.id, ids.third!, ids.lead!);
    });
});
