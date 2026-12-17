import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { MAX_LINK_HOPS } from 'modules/chainlists/timeline/timeline.constants';
import {
    INDEPENDENT_FORM_ROWS_SELECT,
    SETTING_ROWS_SELECT,
    STEP_SETTING_TYPE,
    clearFirstPositionSettings,
    isIndependentFormStep,
    readStepSettings,
    stepFlagIs,
    stepSettingCreates,
    stepSettingUpserts,
} from 'util/settings.util';
import type { StepAction, StepFileUpload, StepSettings } from 'util/settings.util';
import { toStepRecords } from 'util/stepRecord.util';
import { BLUEPRINT_SELECT, STEP_SELECT } from './blueprints.constants';
import type { FormulaField, StepFormLink } from './blueprints.validation';

export type BlueprintRow = Prisma.PipelineBlueprintGetPayload<{ select: typeof BLUEPRINT_SELECT }>;
export type StepRow = Prisma.PipelineBlueprintStepGetPayload<{ select: typeof STEP_SELECT }>;

export interface StepPayload {
    type: 'STEP' | 'LINK';
    name: string;
    color?: string | null;
    doer_ids?: string[];
    duration?: number;
    setting_async_mode?: boolean;
    setting_inherit_time?: boolean;
    setting_examine_timetable?: boolean;
    setting_notify_doers?: boolean;
    setting_choose_doer?: boolean;
    setting_remarks?: boolean;
    setting_form_submit?: boolean;
    form_links?: StepFormLink[];
    setting_file_upload?: StepFileUpload;
    setting_record_location?: boolean;
    setting_additional_duration?: boolean;
    setting_utility_mode?: boolean;
    setting_independent_form?: boolean;
    setting_forward_uploads?: boolean;
    setting_computed_columns?: boolean;
    formula_data?: FormulaField[];
    setting_yes_action?: StepAction;
    setting_yes_jump_step_id?: string | null;
    setting_no_action?: StepAction;
    setting_no_jump_step_id?: string | null;
    setting_skip_action?: StepAction;
    setting_skip_jump_step_id?: string | null;
    link_blueprint_id?: string;
}

export const findBlueprints = (where: Prisma.PipelineBlueprintWhereInput, order: string): Promise<BlueprintRow[]> =>
    prisma.pipelineBlueprint.findMany({
        where,
        select: BLUEPRINT_SELECT,
        orderBy: [{ created_at: order === 'OLDEST' ? 'asc' : 'desc' }, { id: order === 'OLDEST' ? 'asc' : 'desc' }],
    });

export const findBlueprintProjectNames = (blueprintIds: string[]) =>
    prisma.pipelineProject.findMany({
        where: { blueprint_id: { in: blueprintIds } },
        select: { blueprint_id: true, name: true },
    });

export const findBlueprintById = (id: string): Promise<BlueprintRow | null> =>
    prisma.pipelineBlueprint.findUnique({
        where: { id },
        select: BLUEPRINT_SELECT,
    });

export const findBlueprintsByIds = (ids: string[]): Promise<BlueprintRow[]> =>
    prisma.pipelineBlueprint.findMany({
        where: { id: { in: ids } },
        select: BLUEPRINT_SELECT,
    });

export const blueprintExists = (id: string): Promise<boolean> =>
    prisma.pipelineBlueprint
        .findUnique({
            where: { id },
            select: { id: true },
        })
        .then(Boolean);

export const countBlueprints = (): Promise<number> => prisma.pipelineBlueprint.count();

export const createBlueprintRow = (
    data: Prisma.PipelineBlueprintCreateInput,
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<BlueprintRow> =>
    client.pipelineBlueprint.create({
        data,
        select: BLUEPRINT_SELECT,
    });

export const updateBlueprint = (id: string, data: Prisma.PipelineBlueprintUpdateInput): Promise<BlueprintRow> =>
    prisma.pipelineBlueprint.update({
        where: { id },
        data,
        select: BLUEPRINT_SELECT,
    });

export const deleteBlueprint = (id: string) => prisma.pipelineBlueprint.deleteMany({ where: { id } });

export const countProjectsByBlueprint = (blueprintId: string): Promise<number> =>
    prisma.pipelineProject.count({
        where: { blueprint_id: blueprintId },
    });

export const countStepsLinkingTo = (blueprintId: string): Promise<number> =>
    prisma.pipelineBlueprintStep.count({
        where: { link_blueprint_id: blueprintId },
    });

export const findProjectIdsByBlueprint = (blueprintId: string): Promise<string[]> =>
    prisma.pipelineProject
        .findMany({ where: { blueprint_id: blueprintId }, select: { id: true } })
        .then((rows) => rows.map((r) => r.id));

export const findTaskIdsByBlueprint = (blueprintId: string): Promise<string[]> =>
    prisma.chainlistRowTask
        .findMany({ where: { blueprint_id: blueprintId }, select: { id: true } })
        .then((rows) => rows.map((r) => r.id));

export const findLinkEdges = (excludeStepId?: string) =>
    prisma.pipelineBlueprintStep.findMany({
        where: { type: 'LINK', ...(excludeStepId ? { id: { not: excludeStepId } } : {}) },
        select: { blueprint_id: true, link_blueprint_id: true },
    });

export const findLinkedBySteps = (blueprintId: string) =>
    prisma.pipelineBlueprintStep
        .findMany({
            where: { type: 'LINK', link_blueprint_id: blueprintId },
            select: { settings: INDEPENDENT_FORM_ROWS_SELECT },
        })
        .then((rows) => rows.map((row) => ({ setting_independent_form: isIndependentFormStep(row) })));

export const findLastStepPosition = (blueprintId: string) =>
    prisma.pipelineBlueprintStep.aggregate({
        where: { blueprint_id: blueprintId },
        _max: { position: true },
    });

const linkStepRecords = (payload: StepPayload) =>
    toStepRecords(payload.setting_computed_columns ? payload.formula_data : [], []);

const normalStepRecords = (payload: StepPayload) =>
    toStepRecords([], payload.setting_form_submit ? payload.form_links : []);

const normalStepSettings = (payload: StepPayload): Partial<StepSettings> => ({
    setting_async_mode: payload.setting_async_mode,
    setting_inherit_time: payload.setting_inherit_time,
    setting_examine_timetable: payload.setting_examine_timetable,
    setting_notify_doers: payload.setting_notify_doers,
    setting_choose_doer: payload.setting_choose_doer,
    setting_remarks: payload.setting_remarks,
    setting_form_submit: payload.setting_form_submit,
    setting_record_location: payload.setting_record_location,
    setting_additional_duration: payload.setting_additional_duration,
    setting_utility_mode: payload.setting_utility_mode,
    setting_file_upload: payload.setting_file_upload,
    setting_yes_action: payload.setting_yes_action,
    setting_yes_jump_step_id: payload.setting_yes_action === 'CONTINUE_JUMP' ? payload.setting_yes_jump_step_id : null,
    setting_no_action: payload.setting_no_action,
    setting_no_jump_step_id: payload.setting_no_action === 'CONTINUE_JUMP' ? payload.setting_no_jump_step_id : null,
    setting_skip_action: payload.setting_skip_action,
    setting_skip_jump_step_id:
        payload.setting_skip_action === 'CONTINUE_JUMP' ? payload.setting_skip_jump_step_id : null,
});

export const createStep = (
    payload: StepPayload & { blueprint_id: string; position: number },
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StepRow> => {
    const { blueprint_id, position, name, color, type, duration, doer_ids, link_blueprint_id } = payload;
    return client.pipelineBlueprintStep.create({
        data:
            type === 'LINK'
                ? {
                      blueprint_id,
                      position,
                      name,
                      color,
                      type,
                      duration: 0,
                      link_blueprint_id,
                      settings: {
                          create: stepSettingCreates({
                              setting_async_mode: payload.setting_async_mode,
                              setting_independent_form: payload.setting_independent_form,
                              setting_forward_uploads: payload.setting_forward_uploads,
                              setting_computed_columns: payload.setting_computed_columns,
                          }),
                      },
                      records: { create: linkStepRecords(payload) },
                  }
                : {
                      blueprint_id,
                      position,
                      name,
                      color,
                      type,
                      duration: duration!,
                      settings: { create: stepSettingCreates(normalStepSettings(payload)) },
                      records: { create: normalStepRecords(payload) },
                      doers: { create: (doer_ids ?? []).map((doer_id) => ({ doer_id })) },
                  },
        select: STEP_SELECT,
    });
};

export const findStepById = (id: string) =>
    prisma.pipelineBlueprintStep.findUnique({
        where: { id },
        select: {
            id: true,
            blueprint_id: true,
            position: true,
            type: true,
            link_blueprint_id: true,
            doers: { select: { doer_id: true } },
            blueprint: { select: { form: true } },
        },
    });

export const stepsRequireDurationField = (
    blueprintId: string,
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<boolean> =>
    client.pipelineBlueprintStep
        .count({
            where: {
                blueprint_id: blueprintId,
                type: 'STEP',
                ...stepFlagIs(STEP_SETTING_TYPE.ADDITIONAL_DURATION, true),
            },
        })
        .then((count) => count > 0);

export const findFullStepsByIds = (ids: string[]): Promise<StepRow[]> =>
    ids.length === 0
        ? Promise.resolve([])
        : prisma.pipelineBlueprintStep.findMany({ where: { id: { in: ids } }, select: STEP_SELECT });

export const findStepsForJumpFixup = (blueprintId: string, client: Prisma.TransactionClient = prisma) =>
    client.pipelineBlueprintStep
        .findMany({
            where: { blueprint_id: blueprintId },
            select: { id: true, position: true, settings: SETTING_ROWS_SELECT },
        })
        .then((steps) =>
            steps.map(({ id, position, settings }) => {
                const values = readStepSettings(settings);
                return {
                    id,
                    position,
                    setting_yes_action: values.setting_yes_action,
                    setting_yes_jump_step_id: values.setting_yes_jump_step_id,
                    setting_no_action: values.setting_no_action,
                    setting_no_jump_step_id: values.setting_no_jump_step_id,
                    setting_skip_action: values.setting_skip_action,
                    setting_skip_jump_step_id: values.setting_skip_jump_step_id,
                };
            }),
        );

type ContinuationField = 'yes' | 'no' | 'skip';

const continuationSettings = (field: ContinuationField, action: StepAction, jumpStepId: string | null) =>
    field === 'yes'
        ? { setting_yes_action: action, setting_yes_jump_step_id: jumpStepId }
        : field === 'no'
          ? { setting_no_action: action, setting_no_jump_step_id: jumpStepId }
          : { setting_skip_action: action, setting_skip_jump_step_id: jumpStepId };

export const resetStepContinuation = (
    id: string,
    field: ContinuationField,
    client: Prisma.TransactionClient = prisma,
) =>
    client.pipelineBlueprintStep.update({
        where: { id },
        data: {
            updated_at: new Date(),
            settings: { upsert: stepSettingUpserts(id, continuationSettings(field, 'CONTINUE_NEXT', null)) },
        },
    });

export const setStepContinuationJump = (
    id: string,
    field: ContinuationField,
    jumpStepId: string,
    client: Prisma.TransactionClient | typeof prisma = prisma,
) =>
    client.pipelineBlueprintStep.update({
        where: { id },
        data: {
            updated_at: new Date(),
            settings: { upsert: stepSettingUpserts(id, continuationSettings(field, 'CONTINUE_JUMP', jumpStepId)) },
        },
    });

export const lockStepPositions = async (blueprintId: string, tx: Prisma.TransactionClient) => {
    const steps = await tx.$queryRaw<{ id: string; position: number }[]>`
        SELECT id, position FROM "PipelineBlueprintStep"
        WHERE blueprint_id = ${blueprintId}
        ORDER BY id
        FOR UPDATE
    `;
    return steps.sort((a, b) => a.position - b.position);
};

export const updateStepPositions = async (
    changes: { id: string; oldPosition: number; newPosition: number }[],
    tx: Prisma.TransactionClient,
) => {
    for (const { id, oldPosition } of changes) {
        await tx.pipelineBlueprintStep.update({ where: { id }, data: { position: -(oldPosition + 1) } });
    }
    for (const { id, newPosition } of changes) {
        await tx.pipelineBlueprintStep.update({
            where: { id },
            data: {
                position: newPosition,
                ...(newPosition === 0 ? clearFirstPositionSettings : {}),
            },
        });
    }
};

export const updateStep = (
    id: string,
    payload: StepPayload,
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StepRow> => {
    const { name, color, type, duration, doer_ids, link_blueprint_id } = payload;
    return client.pipelineBlueprintStep.update({
        where: { id },
        data:
            type === 'LINK'
                ? {
                      name,
                      color,
                      type,
                      duration: 0,
                      link_blueprint_id,
                      settings: {
                          upsert: stepSettingUpserts(id, {
                              setting_async_mode: payload.setting_async_mode,
                              setting_independent_form: payload.setting_independent_form,
                              setting_forward_uploads: payload.setting_forward_uploads,
                              setting_computed_columns: payload.setting_computed_columns,
                              setting_form_submit: false,
                              setting_inherit_time: false,
                              setting_examine_timetable: false,
                              setting_notify_doers: false,
                              setting_choose_doer: false,
                              setting_remarks: false,
                              setting_record_location: false,
                              setting_additional_duration: false,
                              setting_utility_mode: false,
                              setting_file_upload: 'DISABLED',
                              setting_yes_action: 'CONTINUE_NEXT',
                              setting_yes_jump_step_id: null,
                              setting_no_action: 'STOP',
                              setting_no_jump_step_id: null,
                              setting_skip_action: 'CONTINUE_NEXT',
                              setting_skip_jump_step_id: null,
                          }),
                      },
                      records: { deleteMany: {}, create: linkStepRecords(payload) },
                      doers: { deleteMany: {} },
                  }
                : {
                      name,
                      color,
                      type,
                      duration,
                      settings: {
                          upsert: stepSettingUpserts(id, {
                              ...normalStepSettings(payload),
                              setting_independent_form: false,
                              setting_forward_uploads: false,
                              setting_computed_columns: false,
                          }),
                      },
                      records: { deleteMany: {}, create: normalStepRecords(payload) },
                      link_blueprint_id: null,
                      doers: { deleteMany: {}, create: (doer_ids ?? []).map((doer_id) => ({ doer_id })) },
                  },
        select: STEP_SELECT,
    });
};

export const updateStepAndSyncForm = async (
    id: string,
    payload: StepPayload,
    blueprintId: string,
    resolveForm: (requiresDuration: boolean) => Prisma.InputJsonValue | null,
): Promise<{ step: StepRow; formChanged: boolean }> =>
    prisma.$transaction(async (tx) => {
        const step = await updateStep(id, payload, tx);
        const requiresDuration = await stepsRequireDurationField(blueprintId, tx);
        const nextForm = resolveForm(requiresDuration);
        if (nextForm !== null) {
            await tx.pipelineBlueprint.update({ where: { id: blueprintId }, data: { form: nextForm } });
        }
        return { step, formChanged: nextForm !== null };
    });

export const findTaskAttachmentsByStep = (stepId: string) =>
    prisma.chainlistRowTask.findMany({
        where: { step_id: stepId },
        select: { id: true, project_id: true },
    });

const LINK_DESCENDANT_SELECT = {
    id: true,
    project_id: true,
    blueprint_id: true,
    records: FORM_RECORD_SELECT,
    tasks: {
        select: { id: true, step_id: true, attachments: true, link: { select: { records: FORM_RECORD_SELECT } } },
    },
};

export type LinkedDescendantRow = Prisma.ChainlistRowGetPayload<{ select: typeof LINK_DESCENDANT_SELECT }>;

export const findLinkedDescendantRows = async (taskIds: string[]): Promise<LinkedDescendantRow[]> => {
    const collected: LinkedDescendantRow[] = [];
    let frontier = taskIds;
    let hops = MAX_LINK_HOPS;

    while (frontier.length > 0 && hops-- > 0) {
        const rows = await prisma.chainlistRow.findMany({
            where: { row_task_id: { in: frontier } },
            select: LINK_DESCENDANT_SELECT,
        });
        if (rows.length === 0) break;
        collected.push(...rows);
        frontier = rows.flatMap((r) => r.tasks.map((t) => t.id));
    }

    return collected;
};

export const deleteRowsByIds = (ids: string[]) => prisma.chainlistRow.deleteMany({ where: { id: { in: ids } } });

export const deleteStep = (id: string) =>
    prisma.$transaction([
        prisma.chainlistRowTask.deleteMany({ where: { step_id: id } }),
        prisma.pipelineBlueprintStep.deleteMany({ where: { id } }),
    ]);

export const findTimelineRowsByBlueprint = (blueprintId: string) =>
    prisma.chainlistRow.findMany({
        where: { blueprint_id: blueprintId },
        select: { id: true, project_id: true },
    });

export const syncFormAndCreateTasks = async (
    blueprintId: string,
    form: Prisma.InputJsonValue | null,
    tasks: Prisma.ChainlistRowTaskCreateManyInput[],
) => {
    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (form !== null) {
        ops.push(prisma.pipelineBlueprint.update({ where: { id: blueprintId }, data: { form } }));
    }
    if (tasks.length > 0) {
        ops.push(prisma.chainlistRowTask.createMany({ data: tasks, skipDuplicates: true }));
    }
    if (ops.length > 0) await prisma.$transaction(ops);

    if (tasks.length === 0) return [];
    return prisma.chainlistRowTask.findMany({
        where: { OR: tasks.map((t) => ({ row_id: t.row_id, step_id: t.step_id })) },
        select: { id: true, step_id: true, blueprint_id: true, planned_at: true, row_id: true, project_id: true },
    });
};
