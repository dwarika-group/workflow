import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { err } from 'util/errors.util';
import { toZonedDateKey } from 'util/timezone.util';
import { formResponseLimitMessage } from 'modules/chainlists/formResponseLimits';
import logger from 'util/logger.util';
import { deleteAllChainlistFiles } from 'util/storage.util';
import { BLUEPRINT_SELECT, CHAIN_STEP_SELECT, PROJECT_SELECT, TASK_SELECT, ROW_SELECT } from './timeline.constants';
import {
    createLinkState,
    activateStep,
    applyStepAction,
    chooseTaskDoer,
    reconcileCascadeRows,
} from './timeline.cascade';
import type { CascadeRow, CascadeContext, CascadeState, CascadeStep } from './timeline.cascade';
import { propagateStartCardToParents, reverseStartCardFromParents } from './timeline.propagate';
import {
    INDEPENDENT_FORM_ROWS_SELECT,
    PROJECT_SETTING_ROWS_SELECT,
    PROJECT_SETTING_TYPE,
    SETTING_ROWS_SELECT,
    STEP_SETTING_TYPE,
    projectSettingRows,
    readProjectFormSettings,
    stepFlagIs,
    stepJumpsTo,
    withBlueprintStepSettings,
    withTaskStepSettings,
} from 'util/settings.util';
import type { PropagatedTask } from './timeline.propagate';
import type {
    TaskAttachment,
    ProjectFormSettings,
    ProjectFormSettingInput,
    PublicFormNames,
    DoerChoice,
} from './timeline.types';

export type BlueprintRow = Prisma.PipelineBlueprintGetPayload<{ select: typeof BLUEPRINT_SELECT }>;
export type ProjectRow = Prisma.PipelineProjectGetPayload<{ select: typeof PROJECT_SELECT }>;
export type TaskRow = Prisma.ChainlistRowTaskGetPayload<{ select: typeof TASK_SELECT }>;
export type RowRow = Prisma.ChainlistRowGetPayload<{ select: typeof ROW_SELECT }>;

const dedupeTasks = (tasks: TaskRow[]): TaskRow[] => [...new Map(tasks.map((t) => [t.id, t])).values()];

const withCascadeTransaction = async <T>(run: (tx: Prisma.TransactionClient, state: CascadeState) => Promise<T>) => {
    const state = createLinkState();
    let result: T;
    try {
        result = await prisma.$transaction((tx) => run(tx, state));
    } catch (error) {
        await deleteAllChainlistFiles('form', state.forwardedFileUrls).catch((cleanupError: unknown) => {
            logger.error(`[Storage] Failed to clean up forwarded uploads: ${String(cleanupError)}`);
        });
        throw error;
    }
    await Promise.allSettled([
        deleteAllChainlistFiles('task', state.purgedTaskFileUrls),
        deleteAllChainlistFiles('form', state.purgedFormFileUrls),
    ]).then((outcomes) => {
        for (const outcome of outcomes) {
            if (outcome.status === 'rejected')
                logger.error(`[Storage] Could not finish purge file cleanup: ${String(outcome.reason)}`);
        }
    });
    return result;
};

const rowOrderBy = (order: string): Prisma.ChainlistRowOrderByWithRelationInput[] => {
    const direction = order === 'OLDEST' ? 'asc' : 'desc';
    return [{ serial_number: direction }, { created_at: direction }, { id: direction }];
};

export const compareRowsByOrder =
    (order: string) =>
    (
        a: Pick<RowRow, 'id' | 'serial_number' | 'created_at'>,
        b: Pick<RowRow, 'id' | 'serial_number' | 'created_at'>,
    ) => {
        const ascending =
            a.serial_number - b.serial_number ||
            a.created_at.getTime() - b.created_at.getTime() ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        return order === 'OLDEST' ? ascending : -ascending;
    };

export const findBlueprints = (where: Prisma.PipelineBlueprintWhereInput, order: string): Promise<BlueprintRow[]> =>
    prisma.pipelineBlueprint.findMany({
        where,
        select: BLUEPRINT_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findStepDoerIds = (stepIds: string[]) =>
    prisma.pipelineBlueprintStep.findMany({
        where: { id: { in: stepIds } },
        select: { id: true, doers: { select: { doer_id: true } } },
    });

export const isEmployeeStepDoer = (stepId: string, employeeId: string): Promise<boolean> =>
    prisma.pipelineBlueprintStepDoer
        .findUnique({
            where: { step_id_doer_id: { step_id: stepId, doer_id: employeeId } },
            select: { id: true },
        })
        .then(Boolean);

export const findEmployeeStepDoerSet = async (stepIds: string[], employeeId: string): Promise<Set<string>> => {
    if (stepIds.length === 0) return new Set();
    const rows = await prisma.pipelineBlueprintStepDoer.findMany({
        where: { doer_id: employeeId, step_id: { in: [...new Set(stepIds)] } },
        select: { step_id: true },
    });
    return new Set(rows.map((r) => r.step_id));
};

export const findProjects = (where: Prisma.PipelineProjectWhereInput, order: string): Promise<ProjectRow[]> =>
    prisma.pipelineProject.findMany({
        where,
        select: PROJECT_SELECT,
        orderBy: { created_at: order === 'OLDEST' ? 'asc' : 'desc' },
    });

export const findProjectForUpdateCheck = (id: string) =>
    prisma.pipelineProject.findUnique({
        where: { id },
        select: { id: true, blueprint_id: true },
    });

export const updateProject = (id: string, data: Prisma.PipelineProjectUpdateInput): Promise<ProjectRow> =>
    prisma.pipelineProject.update({ where: { id }, data, select: PROJECT_SELECT });

export const findProjectById = (id: string): Promise<ProjectRow | null> =>
    prisma.pipelineProject.findUnique({ where: { id }, select: PROJECT_SELECT });

export const findPublicFormData = (id: string) =>
    prisma.pipelineProject.findUnique({
        where: { id },
        select: {
            id: true,
            name: true,
            blueprint_id: true,
            blueprint: {
                select: {
                    name: true,
                    steps: { select: { id: true }, take: 1 },
                },
            },
        },
    });

export const findProjectStartNumber = (id: string) =>
    prisma.pipelineProject.findUnique({ where: { id }, select: { start_number: true } });

export const findProjectBase = (id: string) =>
    prisma.pipelineProject.findUnique({
        where: { id },
        select: {
            id: true,
            name: true,
            start_number: true,
            blueprint_id: true,
            doer_mode: true,
            doer_list: { select: { doer_id: true } },
        },
    });

const lockFormTarget = (tx: Prisma.TransactionClient, projectId: string, blueprintId: string) =>
    tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${projectId + ':' + blueprintId}, 0))`;

export const findProjectFormSetting = (
    projectId: string,
    blueprintId: string,
    client: Prisma.TransactionClient = prisma,
): Promise<ProjectFormSettings | null> =>
    client.pipelineProjectSetting
        .findMany({
            where: { project_id: projectId, blueprint_id: blueprintId },
            select: PROJECT_SETTING_ROWS_SELECT.select,
        })
        .then((rows) => (rows.length === 0 ? null : readProjectFormSettings(rows)));

export const upsertProjectFormSetting = async (
    projectId: string,
    blueprintId: string,
    settings: ProjectFormSettingInput,
): Promise<ProjectFormSettings> =>
    prisma.$transaction(async (tx) => {
        await lockFormTarget(tx, projectId, blueprintId);
        const password = settings.setting_password_protect_form;
        const key = { project_id: projectId, blueprint_id: blueprintId };
        const passwordKey = { ...key, name: PROJECT_SETTING_TYPE.PASSWORD_PROTECT_FORM };
        const deadline = settings.response_deadline;
        if (deadline && deadline <= toZonedDateKey(new Date())) {
            const current = await findProjectFormSetting(projectId, blueprintId, tx);
            if (current?.response_deadline !== deadline) throw err('Choose a future response deadline.', 422);
        }
        const limits = {
            serial_number_limit: settings.serial_number_limit,
            response_deadline: deadline ? new Date(deadline + 'T00:00:00Z') : deadline,
        };
        for (const { name, status } of projectSettingRows(settings)) {
            const data = name === PROJECT_SETTING_TYPE.INTERNAL_FORM_ENABLED ? { status, ...limits } : { status };
            await tx.pipelineProjectSetting.upsert({
                where: { project_id_blueprint_id_name: { ...key, name } },
                create: { ...key, name, ...data },
                update: data,
            });
        }
        if (password === null) await tx.pipelineProjectSetting.deleteMany({ where: passwordKey });
        if (typeof password === 'string') {
            await tx.pipelineProjectSetting.upsert({
                where: { project_id_blueprint_id_name: passwordKey },
                create: { ...passwordKey, password },
                update: { password },
            });
        }
        return (await findProjectFormSetting(projectId, blueprintId, tx))!;
    });

export const isProjectAccessible = (id: string, where: Prisma.PipelineProjectWhereInput): Promise<boolean> =>
    prisma.pipelineProject.count({ where: { id, ...where } }).then((count) => count > 0);

export const findBlueprintPublicFormData = (id: string) =>
    prisma.pipelineBlueprint.findUnique({
        where: { id },
        select: {
            id: true,
            name: true,
            steps: { select: { id: true }, take: 1 },
            linked_by_steps: { select: { settings: INDEPENDENT_FORM_ROWS_SELECT } },
        },
    });

export const findPublicFormDefinition = (id: string) =>
    prisma.pipelineBlueprint.findUnique({ where: { id }, select: { form: true } });

export const findPublicFormNames = async (projectId: string, blueprintId: string): Promise<PublicFormNames | null> => {
    const project = await findPublicFormData(projectId);
    if (!project) return null;
    if (project.blueprint_id === blueprintId) {
        return { project_name: project.name, blueprint_name: project.blueprint.name };
    }
    const blueprint = await findBlueprintPublicFormData(blueprintId);
    return blueprint ? { project_name: project.name, blueprint_name: blueprint.name } : null;
};

export const findBlueprintSteps = (id: string) =>
    prisma.pipelineBlueprint
        .findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                form: true,
                steps: { select: CHAIN_STEP_SELECT, orderBy: { position: 'asc' } },
            },
        })
        .then((blueprint) => blueprint && withBlueprintStepSettings(blueprint));

export const findBlueprintsSteps = (ids: string[]) =>
    prisma.pipelineBlueprint
        .findMany({
            where: { id: { in: ids } },
            select: {
                id: true,
                name: true,
                steps: { select: CHAIN_STEP_SELECT, orderBy: { position: 'asc' } },
            },
        })
        .then((blueprints) => blueprints.map((blueprint) => withBlueprintStepSettings(blueprint)));

export const findLinkEdges = (excludeStepId?: string) =>
    prisma.pipelineBlueprintStep.findMany({
        where: { type: 'LINK', ...(excludeStepId ? { id: { not: excludeStepId } } : {}) },
        select: { blueprint_id: true, link_blueprint_id: true },
    });

export const findLastSerialNumber = (projectId: string, blueprintId: string) =>
    prisma.chainlistRow.aggregate({
        where: { project_id: projectId, blueprint_id: blueprintId },
        _max: { serial_number: true },
    });

export const countProjectBlueprintRows = (projectId: string, blueprintId: string): Promise<number> =>
    prisma.chainlistRow.count({ where: { project_id: projectId, blueprint_id: blueprintId } });

export const findTimelineRowsByProject = (
    projectId: string,
    blueprintIds: string[],
    where: Prisma.ChainlistRowWhereInput = {},
    order: string = 'NEWEST',
): Promise<RowRow[]> =>
    prisma.chainlistRow.findMany({
        where: { project_id: projectId, blueprint_id: { in: blueprintIds }, ...where },
        select: ROW_SELECT,
        orderBy: rowOrderBy(order),
    });

export const findTimelinePage = async (
    projectId: string,
    blueprintId: string,
    order: string,
    page: number,
    size: number,
) => {
    const where = { project_id: projectId, blueprint_id: blueprintId };
    const count = await prisma.chainlistRow.count({ where });
    const total_pages = Math.max(1, Math.ceil(count / size));
    const current_page = Math.min(page, total_pages);
    const rows = await prisma.chainlistRow.findMany({
        where,
        select: ROW_SELECT,
        orderBy: rowOrderBy(order),
        skip: (current_page - 1) * size,
        take: size,
    });
    return { rows, pagination: { current_page, total_pages, has_next: current_page < total_pages } };
};

export const findTimelineSearchEmployees = (ids: string[]) =>
    prisma.employee.findMany({
        where: { id: { in: ids }, deleted_at: null },
        select: { id: true, name: true, designation: true, department: true },
    });

export const createMissingTasks = async (
    tasks: Prisma.ChainlistRowTaskCreateManyInput[],
): Promise<(TaskRow & { row_id: string; project_id: string })[]> => {
    await prisma.chainlistRowTask.createMany({ data: tasks, skipDuplicates: true });
    return prisma.chainlistRowTask.findMany({
        where: { OR: tasks.map((t) => ({ row_id: t.row_id, step_id: t.step_id })) },
        select: { ...TASK_SELECT, row_id: true, project_id: true },
    });
};

interface CreateRowWithCascadeInput {
    project_id: string;
    project_name: string;
    blueprint_id: string;
    blueprint_name: string;
    steps: CascadeStep[];
    plannedAt: Date;
    formData: Prisma.JsonValue;
    serialNumberOverride?: number | null;
    submissionMode?: 'internal' | 'external';
}

export const createTimelineRowWithCascade = ({
    project_id,
    project_name,
    blueprint_id,
    blueprint_name,
    steps,
    plannedAt,
    formData,
    serialNumberOverride = null,
    submissionMode,
}: CreateRowWithCascadeInput) =>
    withCascadeTransaction(async (tx, state) => {
        await lockFormTarget(tx, project_id, blueprint_id);
        const current = await tx.pipelineProject.findUnique({
            where: { id: project_id },
            select: { start_number: true, blueprint_id: true },
        });
        const isRootBlueprint = current?.blueprint_id === blueprint_id;

        const maximumSerial =
            (
                await tx.chainlistRow.aggregate({
                    where: { project_id, blueprint_id },
                    _max: { serial_number: true },
                })
            )._max.serial_number ?? 0;
        const nextSerial = (isRootBlueprint ? current?.start_number : null) ?? maximumSerial + 1;
        const serialNumber = serialNumberOverride ?? nextSerial;

        if (submissionMode) {
            const settings = await findProjectFormSetting(project_id, blueprint_id, tx);
            const enabled =
                submissionMode === 'internal'
                    ? settings?.setting_internal_form_enabled
                    : settings?.setting_external_form_enabled;
            if (!enabled) throw err('Form is not accepting responses.', 403);
            const limitError = formResponseLimitMessage(
                settings,
                Math.max(maximumSerial + 1, nextSerial, serialNumber),
            );
            if (limitError) throw err(limitError, 409);
        }

        let startNumberPopped = false;
        if (serialNumberOverride === null && isRootBlueprint && current?.start_number != null) {
            const popped = await tx.pipelineProject.updateMany({
                where: { id: project_id, start_number: current.start_number },
                data: { start_number: null },
            });
            startNumberPopped = popped.count > 0;
        }

        const row = await tx.chainlistRow.create({
            data: {
                project_id,
                blueprint_id,
                form_data: formData as Prisma.InputJsonValue,
                serial_number: serialNumber,
                tasks: {
                    create: steps.map((step, i) => ({
                        project_id,
                        blueprint_id,
                        step_id: step.id,
                        planned_at: i === 0 ? plannedAt : null,
                    })),
                },
            },
            select: ROW_SELECT,
        });

        const firstStep = steps[0]!;
        state.updated.push(row.tasks[0]!);
        state.updated.push(...(await propagateStartCardToParents(tx, row)));

        await activateStep(
            tx,
            {
                taskId: row.tasks[0]!.id,
                rowId: row.id,
                position: firstStep.position,
                step: firstStep,
                plannedAt,
                projectId: project_id,
                projectName: project_name,
                blueprintName: blueprint_name,
                formData,
                serialNumber,
            },
            state,
        );

        if (state.updated.length > 0) {
            const byId = new Map(state.updated.map((t) => [t.id, t]));
            row.tasks = row.tasks.map((t) => byId.get(t.id) ?? t);
        }
        reconcileCascadeRows(state);

        return {
            row,
            notifications: state.notifications,
            newRows: state.newRows,
            startNumberPopped,
            updatedTasks: dedupeTasks(state.updated),
        };
    });

const lockRow = (tx: Prisma.TransactionClient, id: string) =>
    tx.$queryRaw`SELECT 1 FROM "ChainlistRow" WHERE id = ${id} FOR UPDATE`;

const lockTask = (tx: Prisma.TransactionClient, id: string) =>
    tx.$queryRaw`SELECT 1 FROM "ChainlistRowTask" WHERE id = ${id} FOR UPDATE`;

const readLockedTask = async (tx: Prisma.TransactionClient, id: string) => {
    await lockTask(tx, id);
    return tx.chainlistRowTask.findUnique({
        where: { id },
        select: { attachments: true, completed_at: true, cancelled_at: true, planned_at: true, doer_id: true },
    });
};

const attachmentsOf = (task: { attachments: Prisma.JsonValue }): TaskAttachment[] =>
    (task.attachments as TaskAttachment[] | null) ?? [];

export const changeRowFormData = (
    id: string,
    change: (formData: Prisma.JsonValue) => Prisma.JsonValue | undefined,
): Promise<{ row: RowRow; changed: boolean }> =>
    prisma.$transaction(async (tx) => {
        await lockRow(tx, id);
        const locked = await tx.chainlistRow.findUnique({ where: { id }, select: { form_data: true } });
        if (!locked) throw err('Row could not be found.', 404);
        const next = change(locked.form_data);
        const row =
            next !== undefined
                ? await tx.chainlistRow.update({
                      where: { id },
                      data: { form_data: next as Prisma.InputJsonValue },
                      select: ROW_SELECT,
                  })
                : await tx.chainlistRow.findUniqueOrThrow({ where: { id }, select: ROW_SELECT });
        return { row, changed: next !== undefined };
    });

export const findTaskForResolve = (id: string) =>
    prisma.chainlistRowTask
        .findUnique({
            where: { id },
            select: {
                id: true,
                row_id: true,
                project_id: true,
                blueprint_id: true,
                step_id: true,
                planned_at: true,
                completed_at: true,
                cancelled_at: true,
                doer_id: true,
                attachments: true,
                project: { select: { name: true } },
                blueprint: { select: { name: true } },
                row: { select: { form_data: true, serial_number: true } },
                step: {
                    select: {
                        position: true,
                        duration: true,
                        settings: SETTING_ROWS_SELECT,
                    },
                },
            },
        })
        .then((task) => task && withTaskStepSettings(task));

export const findTaskForFileUpload = (id: string) =>
    prisma.chainlistRowTask
        .findUnique({
            where: { id },
            select: {
                id: true,
                project_id: true,
                step_id: true,
                attachments: true,
                doer_id: true,
                planned_at: true,
                step: { select: { settings: SETTING_ROWS_SELECT } },
            },
        })
        .then((task) => task && withTaskStepSettings(task));

export const changeTaskAttachments = (
    id: string,
    change: (attachments: TaskAttachment[]) => TaskAttachment[] | undefined,
): Promise<{ task: TaskRow; changed: boolean }> =>
    prisma.$transaction(async (tx) => {
        const locked = await readLockedTask(tx, id);
        if (!locked) throw err('Task could not be found.', 404);
        const next = change(attachmentsOf(locked));
        const task =
            next !== undefined
                ? await tx.chainlistRowTask.update({
                      where: { id },
                      data: { attachments: next as unknown as Prisma.InputJsonValue },
                      select: TASK_SELECT,
                  })
                : await tx.chainlistRowTask.findUniqueOrThrow({ where: { id }, select: TASK_SELECT });
        return { task, changed: next !== undefined };
    });

export const findRowForRemove = (id: string) =>
    prisma.chainlistRow.findUnique({
        where: { id },
        select: {
            id: true,
            project_id: true,
            blueprint_id: true,
            serial_number: true,
            form_data: true,
            tasks: { select: { id: true, attachments: true, doer_id: true, step_id: true, planned_at: true } },
        },
    });

export const deleteTimelineRowWithReversal = (row: {
    id: string;
    project_id: string;
    blueprint_id: string;
    serial_number: number;
    form_data: Prisma.JsonValue;
}): Promise<PropagatedTask[]> =>
    prisma.$transaction(async (tx) => {
        const updated = await reverseStartCardFromParents(tx, row);
        await tx.chainlistRow.delete({ where: { id: row.id } });
        return updated;
    });

export const findTaskForRemarks = (id: string) =>
    prisma.chainlistRowTask
        .findUnique({
            where: { id },
            select: {
                id: true,
                project_id: true,
                step_id: true,
                doer_id: true,
                planned_at: true,
                step: { select: { settings: SETTING_ROWS_SELECT } },
            },
        })
        .then((task) => task && withTaskStepSettings(task));

export const saveTaskRemarks = (id: string, remarks: string | null): Promise<TaskRow> =>
    prisma.chainlistRowTask.update({ where: { id }, data: { remarks }, select: TASK_SELECT });

export const resolveTaskWithCascade = (
    id: string,
    field: 'completed_at' | 'cancelled_at',
    at: Date,
    ctx: CascadeContext,
    expectedDoerId: string | null,
    settleAttachments: (attachments: TaskAttachment[]) => TaskAttachment[] | undefined,
) =>
    withCascadeTransaction(async (tx, state) => {
        const locked = await readLockedTask(tx, id);
        if (!locked || locked.completed_at || locked.cancelled_at) throw err('Task has already been resolved.', 409);
        if (!locked.planned_at || locked.doer_id !== expectedDoerId) throw err('Task assignment has changed.', 409);
        const attachments = settleAttachments(attachmentsOf(locked));
        const result = await tx.chainlistRowTask.updateMany({
            where: { id, completed_at: null, cancelled_at: null },
            data: {
                [field]: at,
                ...(attachments ? { attachments: attachments as unknown as Prisma.InputJsonValue } : {}),
            },
        });
        if (result.count === 0) throw err('Task has already been resolved.', 409);
        const task = await tx.chainlistRowTask.findUniqueOrThrow({ where: { id }, select: TASK_SELECT });
        if (ctx.stepAsyncMode) {
            state.updated.push(task);
            reconcileCascadeRows(state);
            return {
                tasks: dedupeTasks(state.updated),
                notifications: state.notifications,
                newRows: state.newRows,
                modifiedRow: state.modifiedRow,
            };
        }

        const cascadeCtx: CascadeContext = { ...ctx, currentPlannedAt: task.planned_at ?? undefined, resolvedAt: at };
        const isYes = field === 'completed_at';
        await applyStepAction(
            tx,
            isYes ? ctx.yesAction : ctx.noAction,
            isYes ? ctx.yesJumpStepId : ctx.noJumpStepId,
            task,
            cascadeCtx,
            state,
        );

        reconcileCascadeRows(state);
        return {
            tasks: dedupeTasks(state.updated),
            notifications: state.notifications,
            newRows: state.newRows,
            modifiedRow: state.modifiedRow,
        };
    });

export const findTaskForChooseDoer = (id: string) =>
    prisma.chainlistRowTask
        .findUnique({
            where: { id },
            select: {
                id: true,
                row_id: true,
                project_id: true,
                blueprint_id: true,
                planned_at: true,
                doer_id: true,
                completed_at: true,
                cancelled_at: true,
                returned_at: true,
                project: { select: { name: true } },
                blueprint: { select: { name: true } },
                row: { select: { form_data: true, serial_number: true } },
                step: {
                    select: CHAIN_STEP_SELECT,
                },
            },
        })
        .then((task) => task && withTaskStepSettings(task));

const PREVIOUS_STEP_STATE_SELECT = {
    step_id: true,
    planned_at: true,
    completed_at: true,
    cancelled_at: true,
    doer_id: true,
    step: {
        select: {
            type: true,
            duration: true,
            settings: SETTING_ROWS_SELECT,
        },
    },
} as const;

export const findPreviousStepState = async (rowId: string, targetStepId: string, position: number) => {
    const [immediate, jumpSource] = await Promise.all([
        prisma.chainlistRowTask.findFirst({
            where: {
                row_id: rowId,
                step: { position: { lt: position }, ...stepFlagIs(STEP_SETTING_TYPE.UTILITY_MODE, false) },
            },
            orderBy: { step: { position: 'desc' } },
            select: PREVIOUS_STEP_STATE_SELECT,
        }),
        prisma.chainlistRowTask.findFirst({
            where: {
                row_id: rowId,
                step: { position: { lt: position } },
                OR: [
                    {
                        completed_at: { not: null },
                        step: stepJumpsTo(STEP_SETTING_TYPE.YES_ACTION, targetStepId),
                    },
                    {
                        planned_at: { not: null },
                        cancelled_at: { not: null },
                        step: stepJumpsTo(STEP_SETTING_TYPE.NO_ACTION, targetStepId),
                    },
                    {
                        planned_at: null,
                        cancelled_at: { not: null },
                        step: {
                            AND: [
                                stepJumpsTo(STEP_SETTING_TYPE.SKIP_ACTION, targetStepId),
                                stepFlagIs(STEP_SETTING_TYPE.ASYNC_MODE, false),
                            ],
                        },
                    },
                ],
            },
            select: PREVIOUS_STEP_STATE_SELECT,
        }),
    ]);

    const previous = jumpSource ?? immediate;
    return previous && withTaskStepSettings(previous);
};

export const findLastExecutedStepState = (rowId: string, position: number) =>
    prisma.chainlistRowTask
        .findFirst({
            where: {
                row_id: rowId,
                planned_at: { not: null },
                step: { position: { lt: position }, ...stepFlagIs(STEP_SETTING_TYPE.UTILITY_MODE, false) },
            },
            orderBy: { step: { position: 'desc' } },
            select: PREVIOUS_STEP_STATE_SELECT,
        })
        .then((task) => task && withTaskStepSettings(task));

export const resolveTaskDoerChoice = (
    id: string,
    doerChoice: DoerChoice,
    ctx: CascadeContext,
    expected: { planned_at: Date | null; doer_id: string | null },
) =>
    withCascadeTransaction(async (tx, state) => {
        const task = await readLockedTask(tx, id);
        if (!task || task.completed_at || task.cancelled_at) throw err('Task has already been resolved.', 409);
        if (task.planned_at?.getTime() !== expected.planned_at?.getTime() || task.doer_id !== expected.doer_id) {
            throw err('Task has already been assigned. Please try again.', 409);
        }
        await chooseTaskDoer(tx, { ...ctx, taskId: id, plannedAt: task.planned_at ?? undefined }, doerChoice, state);
        reconcileCascadeRows(state);
        return {
            previousDoerId: task.doer_id,
            wasAssigned: task.planned_at !== null,
            tasks: dedupeTasks(state.updated),
            notifications: state.notifications,
            newRows: state.newRows,
            modifiedRow: state.modifiedRow,
        };
    });

export type { CascadeRow };
