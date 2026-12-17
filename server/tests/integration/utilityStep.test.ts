import { invalidateWorkspaceCaches } from 'modules/chainlists/timeline/timeline.service';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { prisma } from 'config/database.config';
import {
    addTaskAttachments,
    createRowForForm,
    requireAuthenticatedFormEntry,
    resolveTaskSubmission,
    updateTaskRemarks,
} from 'modules/chainlists/chainlists.service';
import { findLastExecutedStepState, findPreviousStepState } from 'modules/chainlists/timeline/timeline.model';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { fetchWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';
import { findChainlistRowTasksInRange } from 'modules/performance/analyze/analyze.model';
import { findPendingChainlistTasks } from 'modules/performance/disputes/disputes.model';
import {
    addBlueprintStep,
    importBlueprintFamily,
    modifyBlueprintStep,
} from 'modules/pipelines/blueprints/blueprints.service';
import { setStepContinuationJump } from 'modules/pipelines/blueprints/blueprints.model';
import type { StepPayload } from 'modules/pipelines/blueprints/blueprints.model';
import { withStepSettings } from 'util/settings.util';
import { clientOrigin } from 'util/origin.util';
import { iStepCreate } from 'modules/pipelines/blueprints/blueprints.validation';
import { createScope, createBlueprint, createProject, createRow, pickEmployees, taskStates } from '../fixtures';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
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

const stepIds = (blueprint: { steps: { id: string }[] }) => blueprint.steps.map((s) => s.id);

const startRow = async (blueprint: { id: string; steps: { id: string }[] }, label: string, plannedAt: Date) => {
    const project = await createProject(scope, blueprint.id, label);
    return createRow(project.id, blueprint.id, stepIds(blueprint), (i) => ({ planned: i === 0 ? plannedAt : null }));
};

describe('utility step in the chain', () => {
    it('completes as the chain reaches it and leaves the next step planned as if it were not there', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility pass', [{}, { utility: true }, {}], doer!.id);
        const row = await startRow(blueprint, 'utility pass', new Date(Date.now() - 2 * HOUR));

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const [first, utility, last] = await taskStates(row.id);
        expect(utility!.planned_at!.getTime()).toBe(first!.completed_at!.getTime());
        expect(utility!.completed_at!.getTime()).toBe(utility!.planned_at!.getTime());
        expect(utility!.cancelled_at).toBeNull();
        expect(last!.planned_at!.getTime() - first!.completed_at!.getTime()).toBe(60 * MINUTE);
        expect(last!.completed_at).toBeNull();
    });

    it('keeps an inherit-time step anchored to the planned time of the step before the utility step', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(
            scope,
            'utility inherit',
            [{}, { utility: true }, { inheritTime: true }],
            doer!.id,
        );
        const plannedAt = new Date(Date.now() - 2 * HOUR);
        const row = await startRow(blueprint, 'utility inherit', plannedAt);

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const states = await taskStates(row.id);
        expect(states[2]!.planned_at!.getTime() - plannedAt.getTime()).toBe(60 * MINUTE);
    });

    it('completes a utility step that ends the chain', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility last', [{}, { utility: true }], doer!.id);
        const row = await startRow(blueprint, 'utility last', new Date());

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const [, utility] = await taskStates(row.id);
        expect(utility!.planned_at).not.toBeNull();
        expect(utility!.completed_at).not.toBeNull();
    });

    it('is completed and passed through when a jump lands on it', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(
            scope,
            'utility jump to',
            [{ yes: 'CONTINUE_JUMP' }, {}, { utility: true }, {}],
            doer!.id,
        );
        await setStepContinuationJump(blueprint.steps[0]!.id, 'yes', blueprint.steps[2]!.id);
        const row = await startRow(blueprint, 'utility jump to', new Date());

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const [, skipped, utility, last] = await taskStates(row.id);
        expect(skipped!.planned_at).toBeNull();
        expect(utility!.planned_at).not.toBeNull();
        expect(utility!.completed_at).not.toBeNull();
        expect(last!.planned_at).not.toBeNull();
    });

    it('stays untouched when a jump passes over it', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(
            scope,
            'utility jump over',
            [{ yes: 'CONTINUE_JUMP' }, { utility: true }, {}, {}],
            doer!.id,
        );
        await setStepContinuationJump(blueprint.steps[0]!.id, 'yes', blueprint.steps[3]!.id);
        const row = await startRow(blueprint, 'utility jump over', new Date());

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const [, utility, skipped, last] = await taskStates(row.id);
        expect(utility!.planned_at).toBeNull();
        expect(utility!.completed_at).toBeNull();
        expect(skipped!.planned_at).toBeNull();
        expect(last!.planned_at).not.toBeNull();
    });

    it('completes when it is the first step of a new entry and plans the step after it', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility first', [{ utility: true }, {}], doer!.id);
        const project = await createProject(scope, blueprint.id, 'utility first');
        await prisma.pipelineProject.update({ where: { id: project.id }, data: { start_number: null } });
        await upsertProjectFormSetting(project.id, blueprint.id, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
        });

        await createRowForForm(await requireAuthenticatedFormEntry(project.id, blueprint.id, null), []);

        const row = await prisma.chainlistRow.findFirstOrThrow({
            where: { project_id: project.id },
            select: { id: true },
        });
        const [utility, next] = await taskStates(row.id);
        expect(utility!.planned_at).not.toBeNull();
        expect(utility!.completed_at!.getTime()).toBe(utility!.planned_at!.getTime());
        expect(next!.planned_at!.getTime() - utility!.planned_at!.getTime()).toBe(60 * MINUTE);
    });
});

describe('utility step and the previous step', () => {
    const setup = async () => {
        const [assigner, utilityDoer] = await pickEmployees(2);
        const blueprint = await createBlueprint(
            scope,
            'utility previous',
            [{ doerId: assigner!.id }, { utility: true, doerId: utilityDoer!.id }, { chooseDoer: true }],
            assigner!.id,
        );
        const project = await createProject(scope, blueprint.id, 'utility previous');
        const now = new Date();
        const row = await createRow(project.id, blueprint.id, stepIds(blueprint), (i) =>
            i < 2 ? { planned: now, completed: now } : {},
        );
        return { assigner: assigner!, utilityDoer: utilityDoer!, blueprint, row };
    };

    it('looks past it for the previous and the last executed step', async () => {
        const { blueprint, row } = await setup();

        expect((await findPreviousStepState(row.id, blueprint.steps[2]!.id, 2))?.step_id).toBe(blueprint.steps[0]!.id);
        expect((await findLastExecutedStepState(row.id, 2))?.step_id).toBe(blueprint.steps[0]!.id);
    });

    it('offers the next Choose Doer step to the doers of the step before it, not to the utility doers', async () => {
        const { assigner, utilityDoer, blueprint } = await setup();
        const chooseStepId = blueprint.steps[2]!.id;

        const forAssigner = await fetchWorkspaceTasks(assigner.id);
        expect(forAssigner.tasks.some((t) => t.step_id === chooseStepId)).toBe(true);

        const forUtilityDoer = await fetchWorkspaceTasks(utilityDoer.id);
        expect(forUtilityDoer.tasks.some((t) => t.step_id === chooseStepId)).toBe(false);
    });
});

describe('utility step exclusions', () => {
    it('never counts toward Performance', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility perf', [{}, { utility: true }], doer!.id);
        const now = new Date();
        const pendingProject = await createProject(scope, blueprint.id, 'utility perf pending');
        const pending = await createRow(pendingProject.id, blueprint.id, stepIds(blueprint), () => ({ planned: now }));
        const doneProject = await createProject(scope, blueprint.id, 'utility perf done');
        const done = await createRow(doneProject.id, blueprint.id, stepIds(blueprint), () => ({
            planned: now,
            completed: now,
        }));
        const start = new Date(Date.now() - DAY);
        const end = new Date(Date.now() + DAY);

        const inRange = new Set((await findChainlistRowTasksInRange(doer!.id, start, end)).map((t) => t.id));
        expect(inRange.has(pending.tasks[0]!.id)).toBe(true);
        expect(inRange.has(done.tasks[0]!.id)).toBe(true);
        expect(inRange.has(pending.tasks[1]!.id)).toBe(false);
        expect(inRange.has(done.tasks[1]!.id)).toBe(false);

        const pendingIds = new Set((await findPendingChainlistTasks(doer!.id, { start, end })).map((t) => t.id));
        expect(pendingIds.has(pending.tasks[0]!.id)).toBe(true);
        expect(pendingIds.has(pending.tasks[1]!.id)).toBe(false);
    });

    it('never appears in the Workspace, even if it is left pending', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility workspace', [{}, { utility: true }], doer!.id);
        const project = await createProject(scope, blueprint.id, 'utility workspace');
        await createRow(project.id, blueprint.id, stepIds(blueprint), () => ({ planned: new Date() }));

        await invalidateWorkspaceCaches([blueprint.id]);
        const { tasks } = await fetchWorkspaceTasks(doer!.id);

        expect(tasks.some((t) => t.step_id === blueprint.steps[0]!.id)).toBe(true);
        expect(tasks.some((t) => t.step_id === blueprint.steps[1]!.id)).toBe(false);
    });
});

describe('utility step task guards', () => {
    const setup = async () => {
        const [doer, outsider] = await pickEmployees(2);
        const blueprint = await createBlueprint(scope, 'utility guards', [{ utility: true }], doer!.id);
        const reachedProject = await createProject(scope, blueprint.id, 'utility guards reached');
        const now = new Date();
        const reached = await createRow(reachedProject.id, blueprint.id, stepIds(blueprint), () => ({
            planned: now,
            completed: now,
        }));
        const unreachedProject = await createProject(scope, blueprint.id, 'utility guards unreached');
        const unreached = await createRow(unreachedProject.id, blueprint.id, stepIds(blueprint), () => ({}));
        return {
            doer: doer!,
            outsider: outsider!,
            reachedTask: reached.tasks[0]!.id,
            unreachedTask: unreached.tasks[0]!.id,
        };
    };

    it('cannot be resolved', async () => {
        const { doer, reachedTask } = await setup();

        await expect(resolveTaskSubmission(reachedTask, 'COMPLETED', doer.id)).rejects.toMatchObject({
            code: 409,
            message: 'Utility steps cannot be resolved.',
        });
    });

    it('takes remarks from its doers once reached, and not before', async () => {
        const { doer, outsider, reachedTask, unreachedTask } = await setup();

        await updateTaskRemarks(reachedTask, 'checked on site', doer.id, null);
        await expect(updateTaskRemarks(reachedTask, 'late edit', doer.id, null)).rejects.toMatchObject({ code: 409 });
        const saved = await prisma.chainlistRowTask.findUniqueOrThrow({
            where: { id: reachedTask },
            select: { remarks: true },
        });
        expect(saved.remarks).toBe('checked on site');

        await expect(updateTaskRemarks(unreachedTask, 'too early', doer.id, null)).rejects.toMatchObject({
            code: 409,
            message: 'Task not active yet.',
        });
        await expect(updateTaskRemarks(reachedTask, 'not mine', outsider.id, null)).rejects.toMatchObject({
            code: 403,
        });
    });

    it('takes files only once reached', async () => {
        const { doer, unreachedTask } = await setup();

        await expect(
            addTaskAttachments(unreachedTask, [{} as Express.Multer.File], 'photo', doer.id),
        ).rejects.toMatchObject({ code: 409, message: 'Task not active yet.' });
    });
});

const blueprintStepPayload = (doerId: string, extra: Record<string, unknown> = {}) =>
    ({
        type: 'STEP',
        doer_ids: [doerId],
        name: 'Utility step integration test',
        color: null,
        duration: 45,
        setting_async_mode: false,
        setting_inherit_time: true,
        setting_examine_timetable: true,
        setting_notify_doers: true,
        setting_choose_doer: true,
        setting_file_upload: 'BLOCK_BOTH',
        setting_remarks: true,
        setting_record_location: true,
        setting_additional_duration: true,
        setting_utility_mode: true,
        setting_yes_action: 'RESTART_PURGE',
        setting_yes_jump_step_id: null,
        setting_no_action: 'CONTINUE_NEXT',
        setting_no_jump_step_id: null,
        ...extra,
    }) as never;

describe('utility step blueprint writes', () => {
    const FIXED = {
        type: 'STEP',
        duration: 0,
        setting_utility_mode: true,
        setting_async_mode: true,
        setting_inherit_time: false,
        setting_examine_timetable: false,
        setting_notify_doers: false,
        setting_choose_doer: false,
        setting_record_location: false,
        setting_additional_duration: false,
        setting_yes_action: 'CONTINUE_NEXT',
        setting_no_action: 'STOP',
        setting_yes_jump_step_id: null,
        setting_no_jump_step_id: null,
    };

    it('forces the fixed fields when a utility step is added or modified', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility write', [{}], doer!.id);

        const added = await addBlueprintStep(blueprint.id, blueprintStepPayload(doer!.id));
        const stored = withStepSettings(
            await prisma.pipelineBlueprintStep.findUniqueOrThrow({
                where: { id: added.step.id },
                include: { doers: true, settings: true },
            }),
        );
        expect(stored).toMatchObject({ ...FIXED, setting_remarks: true, setting_file_upload: 'OPTIONAL' });
        expect(stored.doers.map((d) => d.doer_id)).toEqual([doer!.id]);
        const { form } = await prisma.pipelineBlueprint.findUniqueOrThrow({
            where: { id: blueprint.id },
            select: { form: true },
        });
        expect(form).toEqual([]);

        const modified = await modifyBlueprintStep(
            added.step.id,
            blueprintStepPayload(doer!.id, {
                name: 'Renamed utility step test',
                setting_remarks: false,
                setting_file_upload: 'BLOCK_YES',
                duration: 99,
            }),
        );
        expect(modified.step).toMatchObject({
            name: 'Renamed utility step test',
            duration: 0,
            setting_utility_mode: true,
            setting_remarks: false,
            setting_file_upload: 'OPTIONAL',
        });
    });

    it('validates and stores Form Submit as the only output on a utility step', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility form link', [{}], doer!.id);
        const project = await createProject(scope, blueprint.id, 'utility form link');
        const form = `${clientOrigin()}/form/${project.id}/${blueprint.id}?Name=HEAD%28%22Item%22%29`;
        const form_links = [{ label: 'Submit feedback', form }];
        const payload = blueprintStepPayload(doer!.id, {
            setting_remarks: false,
            setting_file_upload: 'DISABLED',
            setting_form_submit: true,
            form_links,
        }) as StepPayload;
        expect(iStepCreate.schema.safeParse(payload).success).toBe(true);
        for (const invalid of [
            [],
            [{ label: 'x'.repeat(26), form }],
            [{ label: 'Submit feedback', form: form + 'x'.repeat(300) }],
            [{ label: 'Submit feedback', form: form.replace(clientOrigin(), 'https://other.example') }],
        ]) {
            expect(iStepCreate.schema.safeParse({ ...payload, form_links: invalid }).success).toBe(false);
        }
        expect(iStepCreate.schema.safeParse({ ...payload, setting_form_submit: false }).success).toBe(false);

        const added = await addBlueprintStep(blueprint.id, payload);
        expect(added.step.setting_form_submit).toBe(true);
        expect(added.step.form_links).toEqual(form_links);
        const modified = await modifyBlueprintStep(added.step.id, {
            ...payload,
            setting_remarks: true,
            setting_form_submit: false,
            form_links: [],
        });
        expect(modified.step.setting_form_submit).toBe(false);
        expect(modified.step.form_links).toEqual([]);
    });

    it('switches an existing step to utility mode and back', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'utility switch', [{}, {}], doer!.id);
        const regularStepId = blueprint.steps[1]!.id;

        const toUtility = await modifyBlueprintStep(regularStepId, blueprintStepPayload(doer!.id));
        expect(toUtility.step).toMatchObject({ ...FIXED, setting_remarks: true, setting_file_upload: 'OPTIONAL' });

        const toRegular = await modifyBlueprintStep(
            regularStepId,
            blueprintStepPayload(doer!.id, {
                setting_utility_mode: false,
                setting_async_mode: false,
                setting_inherit_time: false,
                setting_examine_timetable: false,
                setting_notify_doers: false,
                setting_choose_doer: false,
                setting_record_location: false,
                setting_additional_duration: false,
                setting_file_upload: 'DISABLED',
                setting_yes_action: 'CONTINUE_NEXT',
                setting_no_action: 'STOP',
                duration: 60,
            }),
        );
        expect(toRegular.step).toMatchObject({
            setting_utility_mode: false,
            setting_async_mode: false,
            duration: 60,
            setting_file_upload: 'DISABLED',
        });
    });

    it('forces the fixed fields on an imported utility step before the other import checks run', async () => {
        const [doer] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: doer!.id }, select: { phone: true } });
        const importStep = (extra: Record<string, unknown>) => ({
            type: 'STEP',
            doer_phones: [phone],
            name: 'Imported step integration test',
            color: null,
            duration: 30,
            ...extra,
        });
        const items = [
            {
                name: `Test utility import ${Date.now()}`,
                description: 'A blueprint imported by the utility step tests',
                form: [{ label: 'Name', type: 'text', min: 1, max: 50, required: true }],
                steps: [
                    importStep({}),
                    importStep({
                        duration: 45,
                        setting_utility_mode: true,
                        setting_remarks: true,
                        setting_additional_duration: true,
                        setting_file_upload: 'BLOCK_NO',
                        setting_yes_action: 'CONTINUE_JUMP',
                        setting_yes_jump_step_position: 2,
                    }),
                    importStep({}),
                ],
            },
        ];

        const created = await importBlueprintFamily(items as never);
        created.forEach((b) => scope.track({ blueprintId: b.id }));

        const steps = (
            await prisma.pipelineBlueprintStep.findMany({
                where: { blueprint_id: created[0]!.id },
                orderBy: { position: 'asc' },
                include: { settings: true },
            })
        ).map((step) => withStepSettings(step));
        expect(steps).toHaveLength(3);
        expect(steps[1]).toMatchObject({ ...FIXED, setting_remarks: true, setting_file_upload: 'OPTIONAL' });
        expect(steps[0]).toMatchObject({ setting_utility_mode: false, duration: 30 });
    });
});
