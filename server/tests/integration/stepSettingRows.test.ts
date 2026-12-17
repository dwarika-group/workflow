import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import { prisma } from 'config/database.config';
import {
    addBlueprintStep,
    modifyBlueprintStep,
    removeBlueprintStep,
    reorderBlueprintSteps,
} from 'modules/pipelines/blueprints/blueprints.service';
import { iStepCreate } from 'modules/pipelines/blueprints/blueprints.validation';
import { findLinkedBySteps, setStepContinuationJump } from 'modules/pipelines/blueprints/blueprints.model';
import { findProjectFormSetting, upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { createScope, createBlueprint, createProject, pickEmployees } from '../fixtures';

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;
let scope = createScope();

beforeAll(() => {
    moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
        if (request === 'modules/pipelines/projects/projects.service') {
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

const settingRows = (stepId: string) => prisma.pipelineBlueprintStepSetting.findMany({ where: { step_id: stepId } });

const rows = async (stepId: string) =>
    Object.fromEntries((await settingRows(stepId)).map((r) => [r.name, r.status_bool]));

const values = async (stepId: string) =>
    Object.fromEntries(
        (await settingRows(stepId))
            .filter((r) => ['FILE_UPLOAD', 'YES_ACTION', 'NO_ACTION', 'SKIP_ACTION'].includes(r.name))
            .map((r) => [r.name, { status_enum: r.status_enum, step_jump_id: r.step_jump_id }]),
    );

const stepBody = (doerId: string, extra: Record<string, unknown> = {}) =>
    iStepCreate.schema.parse({
        type: 'STEP',
        doer_ids: [doerId],
        name: 'Setting rows test step',
        duration: 30,
        setting_async_mode: true,
        setting_inherit_time: true,
        setting_choose_doer: true,
        setting_notify_doers: true,
        setting_remarks: true,
        ...extra,
    }) as never;

describe('pipeline setting rows', () => {
    it('writes default settings on add, upserts on modify, and keeps one row per name', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows add', [{}], doer!.id);
        const first = await addBlueprintStep(blueprint.id, stepBody(doer!.id));
        const stored = await rows(first.step.id);
        expect(Object.keys(stored)).toHaveLength(17);
        expect(stored).toMatchObject({
            ASYNC_MODE: true,
            INHERIT_TIME: true,
            CHOOSE_DOER: true,
            NOTIFY_DOERS: true,
            REMARKS: true,
            UTILITY_MODE: false,
            INDEPENDENT_FORM: false,
            FORWARD_UPLOADS: false,
            COMPUTED_COLUMNS: false,
            FORM_SUBMIT: false,
        });
        expect(await values(first.step.id)).toEqual({
            FILE_UPLOAD: { status_enum: 'DISABLED', step_jump_id: null },
            YES_ACTION: { status_enum: 'CONTINUE_NEXT', step_jump_id: null },
            NO_ACTION: { status_enum: 'STOP', step_jump_id: null },
            SKIP_ACTION: { status_enum: 'CONTINUE_NEXT', step_jump_id: null },
        });
        expect(first.step).toMatchObject({
            setting_async_mode: true,
            setting_inherit_time: true,
            setting_utility_mode: false,
            setting_file_upload: 'DISABLED',
            setting_yes_action: 'CONTINUE_NEXT',
            setting_no_action: 'STOP',
        });

        const modified = await modifyBlueprintStep(
            first.step.id,
            stepBody(doer!.id, { setting_async_mode: false, setting_remarks: false, setting_record_location: true }),
        );
        const after = await rows(first.step.id);
        expect(Object.keys(after)).toHaveLength(17);
        expect(after).toMatchObject({ ASYNC_MODE: false, REMARKS: false, RECORD_LOCATION: true, INHERIT_TIME: true });
        expect(modified.step).toMatchObject({
            setting_async_mode: false,
            setting_remarks: false,
            setting_record_location: true,
        });
        expect(await prisma.pipelineBlueprintStepSetting.count({ where: { step_id: first.step.id } })).toBe(17);
    });

    it('keeps file upload, the actions and the jump target in the enum and step_jump_id columns', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows values', [{}, {}, {}, {}], doer!.id);
        const [source, , target] = blueprint.steps;

        const jumped = await modifyBlueprintStep(
            source!.id,
            stepBody(doer!.id, {
                setting_file_upload: 'BLOCK_BOTH',
                setting_yes_action: 'CONTINUE_JUMP',
                setting_yes_jump_step_id: target!.id,
                setting_no_action: 'RESTART_PURGE',
            }),
        );
        expect(await values(source!.id)).toEqual({
            FILE_UPLOAD: { status_enum: 'BLOCK_BOTH', step_jump_id: null },
            YES_ACTION: { status_enum: 'CONTINUE_JUMP', step_jump_id: target!.id },
            NO_ACTION: { status_enum: 'RESTART_PURGE', step_jump_id: null },
            SKIP_ACTION: { status_enum: 'CONTINUE_NEXT', step_jump_id: null },
        });
        expect(jumped.step).toMatchObject({
            setting_file_upload: 'BLOCK_BOTH',
            setting_yes_action: 'CONTINUE_JUMP',
            setting_yes_jump_step_id: target!.id,
            setting_no_action: 'RESTART_PURGE',
            setting_no_jump_step_id: null,
        });
        expect(await rows(source!.id)).toMatchObject({ FILE_UPLOAD: false, YES_ACTION: false, NO_ACTION: false });

        await modifyBlueprintStep(
            source!.id,
            stepBody(doer!.id, { setting_yes_action: 'CONTINUE_NEXT', setting_yes_jump_step_id: target!.id }),
        );
        expect((await values(source!.id)).YES_ACTION).toEqual({ status_enum: 'CONTINUE_NEXT', step_jump_id: null });
    });

    it('keeps the skip action and its jump target, and resets that jump when its target is removed', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows skip jump', [{}, {}, {}, {}], doer!.id);
        const [first, chooser, , target] = blueprint.steps;
        const skipJump = { setting_skip_action: 'CONTINUE_JUMP', setting_skip_jump_step_id: target!.id };

        const jumped = await modifyBlueprintStep(chooser!.id, stepBody(doer!.id, skipJump));
        expect((await values(chooser!.id)).SKIP_ACTION).toEqual({
            status_enum: 'CONTINUE_JUMP',
            step_jump_id: target!.id,
        });
        expect(jumped.step).toMatchObject({
            setting_skip_action: 'CONTINUE_JUMP',
            setting_skip_jump_step_id: target!.id,
        });

        await expect(
            modifyBlueprintStep(
                first!.id,
                stepBody(doer!.id, { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: target!.id }),
            ),
        ).rejects.toMatchObject({ message: 'Yes Step already used elsewhere.' });

        await removeBlueprintStep(target!.id);
        expect((await values(chooser!.id)).SKIP_ACTION).toEqual({ status_enum: 'CONTINUE_NEXT', step_jump_id: null });
    });

    it('stores the default skip action while Choose Doer is off or the step is first', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows skip default', [{}, {}, {}, {}], doer!.id);
        const [first, chooser, , target] = blueprint.steps;
        const skipJump = { setting_skip_action: 'CONTINUE_JUMP', setting_skip_jump_step_id: target!.id };
        const defaultSkip = { status_enum: 'CONTINUE_NEXT', step_jump_id: null };

        await modifyBlueprintStep(chooser!.id, stepBody(doer!.id, { ...skipJump, setting_choose_doer: false }));
        expect((await values(chooser!.id)).SKIP_ACTION).toEqual(defaultSkip);

        await modifyBlueprintStep(chooser!.id, stepBody(doer!.id, skipJump));
        expect((await values(chooser!.id)).SKIP_ACTION).toEqual({
            status_enum: 'CONTINUE_JUMP',
            step_jump_id: target!.id,
        });
        await reorderBlueprintSteps(
            blueprint.id,
            first!.id,
            chooser!.id,
            blueprint.steps.map(({ id }) => id),
            'swap',
        );
        expect((await values(chooser!.id)).SKIP_ACTION).toEqual(defaultSkip);

        const base = { type: 'STEP', doer_ids: [doer!.id], name: 'Setting rows test step', duration: 30 };
        const withoutStep = { ...base, setting_skip_action: 'CONTINUE_JUMP' };
        expect(iStepCreate.schema.safeParse({ ...withoutStep, setting_choose_doer: true }).success).toBe(false);
        expect(iStepCreate.schema.safeParse({ ...withoutStep, setting_choose_doer: false }).success).toBe(true);
    });

    it('resets a jump when the step it points to is removed', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows jump removal', [{}, {}, {}, {}], doer!.id);
        const [source, bystander, target] = blueprint.steps;
        await modifyBlueprintStep(
            source!.id,
            stepBody(doer!.id, { setting_yes_action: 'CONTINUE_JUMP', setting_yes_jump_step_id: target!.id }),
        );
        expect((await values(source!.id)).YES_ACTION).toEqual({
            status_enum: 'CONTINUE_JUMP',
            step_jump_id: target!.id,
        });

        await removeBlueprintStep(target!.id);

        expect((await values(source!.id)).YES_ACTION).toEqual({ status_enum: 'CONTINUE_NEXT', step_jump_id: null });
        expect((await values(bystander!.id)).YES_ACTION).toEqual({ status_enum: 'CONTINUE_NEXT', step_jump_id: null });
        expect(await prisma.pipelineBlueprintStepSetting.count({ where: { step_id: target!.id } })).toBe(0);
    });

    it('only accepts a step id as step_jump_id and clears it when that step is deleted', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows payload fk', [{}, {}, {}, {}], doer!.id);
        const [source, , target] = blueprint.steps;
        const where = { step_id_name: { step_id: source!.id, name: 'YES_ACTION' as const } };

        await expect(
            prisma.pipelineBlueprintStepSetting.update({ where, data: { step_jump_id: 'not-a-step' } }),
        ).rejects.toMatchObject({ code: 'P2003' });

        await setStepContinuationJump(source!.id, 'yes', target!.id);
        expect((await values(source!.id)).YES_ACTION).toEqual({
            status_enum: 'CONTINUE_JUMP',
            step_jump_id: target!.id,
        });

        await prisma.pipelineBlueprintStep.delete({ where: { id: target!.id } });
        expect((await values(source!.id)).YES_ACTION).toEqual({ status_enum: 'CONTINUE_JUMP', step_jump_id: null });
    });

    it('switches inherit time and choose doer off for the step that lands first (swap and move)', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows first', [{}], doer!.id);
        const second = await addBlueprintStep(blueprint.id, stepBody(doer!.id));
        const third = await addBlueprintStep(
            blueprint.id,
            stepBody(doer!.id, { name: 'Setting rows test step three' }),
        );
        const firstId = blueprint.steps[0]!.id;

        await reorderBlueprintSteps(
            blueprint.id,
            firstId,
            second.step.id,
            [firstId, second.step.id, third.step.id],
            'swap',
        );
        expect(await rows(second.step.id)).toMatchObject({
            INHERIT_TIME: false,
            CHOOSE_DOER: false,
            NOTIFY_DOERS: true,
            ASYNC_MODE: true,
            REMARKS: true,
        });
        const positions = await prisma.pipelineBlueprintStep.findMany({
            where: { blueprint_id: blueprint.id },
            orderBy: { position: 'asc' },
            select: { id: true },
        });
        expect(positions[0]!.id).toBe(second.step.id);

        await reorderBlueprintSteps(
            blueprint.id,
            third.step.id,
            second.step.id,
            positions.map(({ id }) => id),
            'move',
        );
        expect(await rows(third.step.id)).toMatchObject({
            INHERIT_TIME: false,
            CHOOSE_DOER: false,
            NOTIFY_DOERS: true,
        });
        expect(await rows(second.step.id)).toMatchObject({ INHERIT_TIME: false, NOTIFY_DOERS: true });
    });

    it('keeps the linked blueprint serial field in sync with the independent form row', async () => {
        const [doer] = await pickEmployees(1);
        const target = await createBlueprint(scope, 'rows link target', [{}], doer!.id);
        const host = await createBlueprint(scope, 'rows link host', [{}], doer!.id);
        const linkBody = (independent: boolean) =>
            iStepCreate.schema.parse({
                type: 'LINK',
                name: 'Setting rows link test step',
                link_blueprint_id: target.id,
                setting_async_mode: true,
                setting_independent_form: independent,
            }) as never;

        const added = await addBlueprintStep(host.id, linkBody(true));
        expect(await rows(added.step.id)).toMatchObject({
            ASYNC_MODE: true,
            INDEPENDENT_FORM: true,
            UTILITY_MODE: false,
        });
        expect(await findLinkedBySteps(target.id)).toEqual([{ setting_independent_form: true }]);
        const withSerial = await prisma.pipelineBlueprint.findUniqueOrThrow({
            where: { id: target.id },
            select: { form: true },
        });
        expect((withSerial.form as { type: string }[]).some((f) => f.type === 'serial')).toBe(true);

        await modifyBlueprintStep(added.step.id, linkBody(false));
        expect(await rows(added.step.id)).toMatchObject({ INDEPENDENT_FORM: false, ASYNC_MODE: true });
        expect(await findLinkedBySteps(target.id)).toEqual([{ setting_independent_form: false }]);
        const withoutSerial = await prisma.pipelineBlueprint.findUniqueOrThrow({
            where: { id: target.id },
            select: { form: true },
        });
        expect((withoutSerial.form as { type: string }[]).some((f) => f.type === 'serial')).toBe(false);
    });

    it('removes the setting rows with their step', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows cascade', [{}], doer!.id);
        const added = await addBlueprintStep(blueprint.id, stepBody(doer!.id));
        expect(await prisma.pipelineBlueprintStepSetting.count({ where: { step_id: added.step.id } })).toBe(17);
        await prisma.pipelineBlueprintStep.delete({ where: { id: added.step.id } });
        expect(await prisma.pipelineBlueprintStepSetting.count({ where: { step_id: added.step.id } })).toBe(0);
    });

    it('keeps exactly two form setting rows per project and blueprint', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows project', [{}], doer!.id);
        const project = await createProject(scope, blueprint.id, 'rows project');
        const rowCount = () =>
            prisma.pipelineProjectSetting.count({ where: { project_id: project.id, blueprint_id: blueprint.id } });

        expect(await findProjectFormSetting(project.id, blueprint.id)).toBeNull();

        await upsertProjectFormSetting(project.id, blueprint.id, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
        });
        expect(await rowCount()).toBe(2);
        expect(await findProjectFormSetting(project.id, blueprint.id)).toEqual({
            setting_internal_form_enabled: true,
            setting_external_form_enabled: false,
            setting_password_protect_form: null,
        });

        await upsertProjectFormSetting(project.id, blueprint.id, {
            setting_internal_form_enabled: false,
            setting_external_form_enabled: true,
        });
        expect(await rowCount()).toBe(2);
        expect(await findProjectFormSetting(project.id, blueprint.id)).toEqual({
            setting_internal_form_enabled: false,
            setting_external_form_enabled: true,
            setting_password_protect_form: null,
        });
    });

    it('keeps a password row only while the form is password protected', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'rows password', [{}], doer!.id);
        const project = await createProject(scope, blueprint.id, 'rows password');
        const rowCount = () =>
            prisma.pipelineProjectSetting.count({ where: { project_id: project.id, blueprint_id: blueprint.id } });
        const save = (external: boolean, password?: string | null) =>
            upsertProjectFormSetting(project.id, blueprint.id, {
                setting_internal_form_enabled: false,
                setting_external_form_enabled: external,
                ...(password !== undefined ? { setting_password_protect_form: password } : {}),
            });

        await save(true, 'Open#25');
        expect(await rowCount()).toBe(3);
        await save(true, 'Changed');
        expect(await rowCount()).toBe(3);
        await save(true, null);
        expect(await rowCount()).toBe(2);
        await save(true, 'Open#25');
        await save(false);
        expect(await rowCount()).toBe(3);
        await save(false, null);
        expect(await rowCount()).toBe(2);
    });
});
