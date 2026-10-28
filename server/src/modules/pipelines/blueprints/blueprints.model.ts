import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { MAX_LINK_HOPS } from 'modules/chainlists/timeline/timeline.constants';
import {
    INDEPENDENT_SCHEMA_ROWS_SELECT,
    SETTING_ROWS_SELECT,
    STEP_SETTING_TYPE,
    clearFirstPositionSettings,
    isIndependentSchemaStep,
    readStepSettings,
    stepFlagIs,
    stepSettingCreates,
    stepSettingUpserts,
} from 'util/settings.util';
import type { StepAction, StepFileUpload } from 'util/settings.util';
import { BLUEPRINT_SELECT, STEP_SELECT } from './blueprints.constants';
import type { FormulaField } from './blueprints.validation';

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
    setting_file_upload?: StepFileUpload;
    setting_remarks?: boolean;
    setting_record_location?: boolean;
    setting_additional_duration?: boolean;
    setting_utility_mode?: boolean;
    setting_independent_schema?: boolean;
    formula_data?: FormulaField[] | null;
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
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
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

export const deleteBlueprint = (id: string) => prisma.pipelineBlueprint.delete({ where: { id } });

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
            select: { settings: INDEPENDENT_SCHEMA_ROWS_SELECT },
        })
        .then((rows) => rows.map((row) => ({ setting_independent_schema: isIndependentSchemaStep(row) })));

export const findLastStepPosition = (blueprintId: string) =>
    prisma.pipelineBlueprintStep.aggregate({
        where: { blueprint_id: blueprintId },
        _max: { position: true },
    });

export const createStep = (
    {
        blueprint_id,
        position,
        name,
        color,
        type,
        duration,
        doer_ids,
        setting_async_mode,
        setting_inherit_time,
        setting_examine_timetable,
        setting_notify_doers,
        setting_choose_doer,
        setting_file_upload,
        setting_remarks,
        setting_record_location,
        setting_additional_duration,
        setting_utility_mode,
        setting_independent_schema,
        formula_data,
        setting_yes_action,
        setting_yes_jump_step_id,
        setting_no_action,
        setting_no_jump_step_id,
        setting_skip_action,
        setting_skip_jump_step_id,
        link_blueprint_id,
    }: StepPayload & { blueprint_id: string; position: number },
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StepRow> =>
    client.pipelineBlueprintStep.create({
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
                      settings: { create: stepSettingCreates({ setting_async_mode, setting_independent_schema }) },
                      formula_data: formula_data ?? Prisma.DbNull,
                  }
                : {
                      blueprint_id,
                      position,
                      name,
                      color,
                      type,
                      duration: duration!,
                      settings: {
                          create: stepSettingCreates({
                              setting_async_mode,
                              setting_inherit_time,
                              setting_examine_timetable,
                              setting_notify_doers,
                              setting_choose_doer,
                              setting_remarks,
                              setting_record_location,
                              setting_additional_duration,
                              setting_utility_mode,
                              setting_file_upload,
                              setting_yes_action,
                              setting_yes_jump_step_id:
                                  setting_yes_action === 'CONTINUE_JUMP' ? setting_yes_jump_step_id : null,
                              setting_no_action,
                              setting_no_jump_step_id:
                                  setting_no_action === 'CONTINUE_JUMP' ? setting_no_jump_step_id : null,
                              setting_skip_action,
                              setting_skip_jump_step_id:
                                  setting_skip_action === 'CONTINUE_JUMP' ? setting_skip_jump_step_id : null,
                          }),
                      },
                      doers: { create: (doer_ids ?? []).map((doer_id) => ({ doer_id })) },
                  },
        select: STEP_SELECT,
    });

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
            blueprint: { select: { form_schema: true } },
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

export const findStepsByIds = (ids: string[]) =>
    prisma.pipelineBlueprintStep.findMany({
        where: { id: { in: ids } },
        select: { id: true, blueprint_id: true, position: true },
    });

export const findFullStepsByIds = (ids: string[]): Promise<StepRow[]> =>
    ids.length === 0
        ? Promise.resolve([])
        : prisma.pipelineBlueprintStep.findMany({ where: { id: { in: ids } }, select: STEP_SELECT });

export const findStepsForJumpFixup = (blueprintId: string) =>
    prisma.pipelineBlueprintStep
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

export const resetStepContinuation = (id: string, field: ContinuationField) =>
    prisma.pipelineBlueprintStep.update({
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

export const findStepPositions = (blueprintId: string) =>
    prisma.pipelineBlueprintStep.findMany({
        where: { blueprint_id: blueprintId },
        orderBy: { position: 'asc' },
        select: { id: true, position: true },
    });

const byIdAsc = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export const moveStepPositions = (
    changes: { id: string; oldPosition: number; newPosition: number; landsFirst: boolean }[],
): Promise<StepRow[]> =>
    prisma.$transaction(async (tx) => {
        const ordered = [...changes].sort(byIdAsc);
        for (const c of ordered) {
            await tx.pipelineBlueprintStep.update({ where: { id: c.id }, data: { position: -(c.oldPosition + 1) } });
        }
        const updatedById = new Map<string, StepRow>();
        for (const c of ordered) {
            const step = await tx.pipelineBlueprintStep.update({
                where: { id: c.id },
                data: {
                    position: c.newPosition,
                    ...(c.landsFirst ? clearFirstPositionSettings : {}),
                },
                select: STEP_SELECT,
            });
            updatedById.set(c.id, step);
        }
        return changes.map((c) => updatedById.get(c.id)!);
    });

export const swapStepPositions = async (
    aId: string,
    aPosition: number,
    bId: string,
    bPosition: number,
    { stepALandsFirst, stepBLandsFirst }: { stepALandsFirst: boolean; stepBLandsFirst: boolean },
): Promise<{ stepA: StepRow; stepB: StepRow }> => {
    type SwapEntry = { id: string; finalPosition: number; landsFirst: boolean; role: 'a' | 'b' };
    const [first, second] = [
        { id: aId, finalPosition: bPosition, landsFirst: stepALandsFirst, role: 'a' as const },
        { id: bId, finalPosition: aPosition, landsFirst: stepBLandsFirst, role: 'b' as const },
    ].sort(byIdAsc) as [SwapEntry, SwapEntry];

    const [, secondUpdated, firstUpdated] = await prisma.$transaction([
        prisma.pipelineBlueprintStep.update({ where: { id: first.id }, data: { position: -1 } }),
        prisma.pipelineBlueprintStep.update({
            where: { id: second.id },
            data: {
                position: second.finalPosition,
                ...(second.landsFirst ? clearFirstPositionSettings : {}),
            },
            select: STEP_SELECT,
        }),
        prisma.pipelineBlueprintStep.update({
            where: { id: first.id },
            data: {
                position: first.finalPosition,
                ...(first.landsFirst ? clearFirstPositionSettings : {}),
            },
            select: STEP_SELECT,
        }),
    ]);

    const byRole = { [first.role]: firstUpdated, [second.role]: secondUpdated } as Record<'a' | 'b', StepRow>;
    return { stepA: byRole.a, stepB: byRole.b };
};

export const updateStep = (
    id: string,
    {
        name,
        color,
        type,
        duration,
        doer_ids,
        setting_async_mode,
        setting_inherit_time,
        setting_examine_timetable,
        setting_notify_doers,
        setting_choose_doer,
        setting_file_upload,
        setting_remarks,
        setting_record_location,
        setting_additional_duration,
        setting_utility_mode,
        setting_independent_schema,
        formula_data,
        setting_yes_action,
        setting_yes_jump_step_id,
        setting_no_action,
        setting_no_jump_step_id,
        setting_skip_action,
        setting_skip_jump_step_id,
        link_blueprint_id,
    }: StepPayload,
    client: Prisma.TransactionClient | typeof prisma = prisma,
): Promise<StepRow> =>
    client.pipelineBlueprintStep.update({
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
                              setting_async_mode,
                              setting_independent_schema,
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
                      formula_data: formula_data ?? Prisma.DbNull,
                      doers: { deleteMany: {} },
                  }
                : {
                      name,
                      color,
                      type,
                      duration,
                      settings: {
                          upsert: stepSettingUpserts(id, {
                              setting_async_mode,
                              setting_inherit_time,
                              setting_examine_timetable,
                              setting_notify_doers,
                              setting_choose_doer,
                              setting_remarks,
                              setting_record_location,
                              setting_additional_duration,
                              setting_utility_mode,
                              setting_independent_schema: false,
                              setting_file_upload,
                              setting_yes_action,
                              setting_yes_jump_step_id:
                                  setting_yes_action === 'CONTINUE_JUMP' ? setting_yes_jump_step_id : null,
                              setting_no_action,
                              setting_no_jump_step_id:
                                  setting_no_action === 'CONTINUE_JUMP' ? setting_no_jump_step_id : null,
                              setting_skip_action,
                              setting_skip_jump_step_id:
                                  setting_skip_action === 'CONTINUE_JUMP' ? setting_skip_jump_step_id : null,
                          }),
                      },
                      formula_data: Prisma.DbNull,
                      link_blueprint_id: null,
                      doers: { deleteMany: {}, create: (doer_ids ?? []).map((doer_id) => ({ doer_id })) },
                  },
        select: STEP_SELECT,
    });

export const updateStepAndSyncFormSchema = async (
    id: string,
    payload: StepPayload,
    blueprintId: string,
    resolveFormSchema: (requiresDuration: boolean) => Prisma.InputJsonValue | null,
): Promise<{ step: StepRow; formSchemaChanged: boolean }> =>
    prisma.$transaction(async (tx) => {
        const step = await updateStep(id, payload, tx);
        const requiresDuration = await stepsRequireDurationField(blueprintId, tx);
        const nextFormSchema = resolveFormSchema(requiresDuration);
        if (nextFormSchema !== null) {
            await tx.pipelineBlueprint.update({ where: { id: blueprintId }, data: { form_schema: nextFormSchema } });
        }
        return { step, formSchemaChanged: nextFormSchema !== null };
    });

export const findTaskAttachmentsByStep = (stepId: string) =>
    prisma.chainlistRowTask.findMany({
        where: { step_id: stepId },
        select: { id: true, attachments: true },
    });

const LINK_DESCENDANT_SELECT = {
    id: true,
    project_id: true,
    blueprint_id: true,
    form_data: true,
    tasks: { select: { id: true, attachments: true } },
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
        prisma.pipelineBlueprintStep.delete({ where: { id } }),
    ]);

export const findTimelineRowsByBlueprint = (blueprintId: string) =>
    prisma.chainlistRow.findMany({
        where: { blueprint_id: blueprintId },
        select: { id: true, project_id: true },
    });

export const syncFormSchemaAndCreateTasks = async (
    blueprintId: string,
    formSchema: Prisma.InputJsonValue | null,
    tasks: Prisma.ChainlistRowTaskCreateManyInput[],
) => {
    const ops: Prisma.PrismaPromise<unknown>[] = [];
    if (formSchema !== null) {
        ops.push(prisma.pipelineBlueprint.update({ where: { id: blueprintId }, data: { form_schema: formSchema } }));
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
