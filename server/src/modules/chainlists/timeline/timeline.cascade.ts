import { Prisma } from '@prisma/client';
import { err } from 'util/errors.util';
import { createCalendar, loadSchedule } from 'util/office.util';
import { zonedDateAtMinutes, getZonedMinutesSinceMidnight } from 'util/timezone.util';
import {
    chainlistFileReference,
    copyChainlistFile,
    copyChainlistFileByUrl,
    formAttachmentUrls,
    parseChainlistFilename,
} from 'util/storage.util';
import { withBlueprintStepSettings, withTaskStepSettings } from 'util/settings.util';
import type { StepAction, WithStepSettings } from 'util/settings.util';
import {
    TASK_SELECT,
    ROW_SELECT,
    CHAIN_STEP_SELECT,
    MAX_LINK_HOPS,
    MAX_ROWS_PER_PROJECT_BLUEPRINT,
} from './timeline.constants';
import { propagateStartCardToParents } from './timeline.propagate';
import type { TaskAttachment, DoerChoice } from './timeline.types';

type FormDataField = { type: string; label?: string; data: string | string[] };

const fulfilledCopy = <T>(result: PromiseSettledResult<T>): T => {
    if (result.status === 'rejected') throw result.reason;
    return result.value;
};

const duplicateFormDataFiles = async (
    projectId: string,
    state: CascadeState,
    formData: Prisma.JsonValue | undefined,
): Promise<Prisma.InputJsonValue> => {
    const entries = (formData as FormDataField[] | null) ?? [];
    const copyUrl = async (url: string): Promise<string> => {
        if (!url) return url;
        const reference = await copyChainlistFileByUrl(projectId, url);
        state.copiedFormFiles.push(reference);
        return reference;
    };

    const copied = await Promise.allSettled(
        entries.map(async (entry): Promise<FormDataField> => {
            if (entry.type !== 'photos' && entry.type !== 'documents') return entry;
            const data = Array.isArray(entry.data)
                ? await Promise.allSettled(entry.data.map(copyUrl)).then((results) => results.map(fulfilledCopy))
                : [];
            return { ...entry, data };
        }),
    );
    return copied.map(fulfilledCopy);
};

type Client = Prisma.TransactionClient;

export type CascadeStep = WithStepSettings<
    Prisma.PipelineBlueprintStepGetPayload<{ select: typeof CHAIN_STEP_SELECT }>
>;
export type CascadeTask = Prisma.ChainlistRowTaskGetPayload<{ select: typeof TASK_SELECT }>;
export type CascadeRow = Prisma.ChainlistRowGetPayload<{ select: typeof ROW_SELECT }>;

export interface NewRowEvent {
    project_id: string;
    row: CascadeRow;
}

export interface CascadeNotification {
    doerIds: string[];
    stepName: string;
    serialNumber: number;
    blueprintName: string;
    projectName: string;
}

export interface CascadeState {
    updated: CascadeTask[];
    notifications: CascadeNotification[];
    newRows: NewRowEvent[];
    modifiedRow: NewRowEvent | null;
    purgedTaskFileUrls: string[];
    purgedFormFileUrls: string[];
    copiedFormFiles: string[];
    hopsLeft: number;
}

export interface CascadeContext {
    taskId?: string;
    rowId?: string;
    position?: number;
    step?: CascadeStep;
    blueprintId?: string;
    projectId?: string;
    projectName?: string;
    blueprintName?: string;
    formData?: Prisma.JsonValue;
    serialNumber?: number;
    plannedAt?: Date;
    currentPlannedAt?: Date;
    currentDuration?: number;
    resolvedAt?: Date;
    chosenDoerId?: string | null;
    previousPlannedAt?: Date;
    previousResolvedAt?: Date;
    previousDuration?: number;
    stepAsyncMode?: boolean;
    yesAction?: StepAction;
    yesJumpStepId?: string | null;
    noAction?: StepAction;
    noJumpStepId?: string | null;
}

const parseMinutesSinceMidnight = (time: string): number => {
    const [hour, minute] = time.split(':').map(Number) as [number, number];
    return hour * 60 + minute;
};

const extractDurationValue = (formData: Prisma.JsonValue | undefined): number => {
    const entries = Array.isArray(formData) ? (formData as { type?: string; data?: unknown }[]) : [];
    const entry = entries.find((e) => e?.type === 'duration');
    const value = typeof entry?.data === 'string' ? Number(entry.data) : 0;
    return Number.isFinite(value) ? value : 0;
};

export const effectiveStepDuration = (
    step: { duration: number; setting_additional_duration: boolean },
    formData: Prisma.JsonValue | undefined,
): number => (step.setting_additional_duration ? step.duration + extractDurationValue(formData) : step.duration);

const applyTimetableAdjust = async (
    tx: Client,
    projectId: string,
    nextStep: CascadeStep,
    naive: Date,
    chosenDoerId?: string | null,
): Promise<Date> => {
    const [cal, project] = await Promise.all([
        createCalendar(),
        tx.pipelineProject.findUniqueOrThrow({
            where: { id: projectId },
            select: { doer_mode: true, doer_list: { select: { doer_id: true } } },
        }),
    ]);
    const listed = new Set(project.doer_list.map(({ doer_id }) => doer_id));
    const assigned = chosenDoerId ? [chosenDoerId] : nextStep.doers.map(({ doer_id }) => doer_id);
    const doerIds = assigned.filter((id) => {
        if (project.doer_mode === 'WHITELIST') return listed.has(id);
        if (project.doer_mode === 'BLACKLIST') return !listed.has(id);
        return true;
    });
    const doerOnLeave = await Promise.all(doerIds.map((id) => cal.isOnLeave(id, naive)));
    const isBlocked = cal.isOfficeClosed(naive) || (doerIds.length > 0 && doerOnLeave.every(Boolean));
    if (!isBlocked) return naive;

    const availableFrom = await cal.nextAvailableForAll(naive, doerIds);
    if (!availableFrom) return naive;

    if (nextStep.setting_inherit_time) {
        return zonedDateAtMinutes(availableFrom, getZonedMinutesSinceMidnight(naive));
    }

    const schedules = await Promise.all(doerIds.map((id) => loadSchedule(id)));
    const startMinutes = schedules
        .filter((s): s is NonNullable<typeof s> => !!s?.start_time)
        .map((s) => parseMinutesSinceMidnight(s.start_time!));
    if (startMinutes.length === 0) return availableFrom;

    const avgMinutes = Math.round(startMinutes.reduce((a, b) => a + b, 0) / startMinutes.length);
    return zonedDateAtMinutes(availableFrom, avgMinutes);
};

export const computeNextPlannedAt = async (
    tx: Client,
    projectId: string,
    nextStep: CascadeStep,
    previousPlannedAt: Date,
    resolvedAt: Date,
    formData: Prisma.JsonValue | undefined,
    chosenDoerId?: string | null,
): Promise<Date> => {
    const nextDuration = effectiveStepDuration(nextStep, formData);
    const naive = nextStep.setting_inherit_time
        ? new Date(previousPlannedAt.getTime() + nextDuration * 60000)
        : new Date(resolvedAt.getTime() + nextDuration * 60000);

    return nextStep.setting_examine_timetable
        ? applyTimetableAdjust(tx, projectId, nextStep, naive, chosenDoerId)
        : naive;
};

const buildNotification = ({
    step,
    blueprintName,
    projectName,
    serialNumber,
    doerIds,
}: {
    step: CascadeStep;
    blueprintName: string;
    projectName: string;
    serialNumber: number;
    doerIds: string[];
}): CascadeNotification => ({
    doerIds,
    stepName: step.name,
    serialNumber,
    blueprintName,
    projectName,
});

export const createLinkState = (): CascadeState => ({
    updated: [],
    notifications: [],
    newRows: [],
    modifiedRow: null,
    purgedTaskFileUrls: [],
    purgedFormFileUrls: [],
    copiedFormFiles: [],
    hopsLeft: MAX_LINK_HOPS,
});

export function reconcileCascadeRows(state: CascadeState): void {
    if (state.updated.length === 0) return;
    const byId = new Map(state.updated.map((t) => [t.id, t]));
    const patchRow = (row: CascadeRow): CascadeRow => ({
        ...row,
        tasks: row.tasks.map((t) => byId.get(t.id) ?? t),
    });
    state.newRows = state.newRows.map((nr) => ({ ...nr, row: patchRow(nr.row) }));
    if (state.modifiedRow) state.modifiedRow = { ...state.modifiedRow, row: patchRow(state.modifiedRow.row) };
}

function queueStepDoerNotification(ctx: CascadeContext, state: CascadeState, chosenDoerId?: string | null) {
    const step = ctx.step!;
    if (step.setting_notify_doers) {
        const doerIds = chosenDoerId ? [chosenDoerId] : step.doers.map((d) => d.doer_id);
        if (doerIds.length > 0) {
            state.notifications.push(
                buildNotification({
                    step,
                    blueprintName: ctx.blueprintName!,
                    projectName: ctx.projectName!,
                    serialNumber: ctx.serialNumber!,
                    doerIds,
                }),
            );
        }
    }
}

export async function activateStep(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<void> {
    const step = ctx.step!;

    queueStepDoerNotification(ctx, state, ctx.chosenDoerId);

    const { chosenDoerId: _chosenDoerId, ...forwardCtx } = ctx;

    if (step.type === 'LINK') {
        await resolveLinkStep(tx, forwardCtx, state);
    } else if (step.setting_utility_mode) {
        const completed = await tx.chainlistRowTask.update({
            where: { id: ctx.taskId },
            data: { completed_at: ctx.plannedAt },
            select: TASK_SELECT,
        });
        state.updated.push(completed);
        await continueChain(
            tx,
            {
                ...forwardCtx,
                currentPlannedAt: forwardCtx.currentPlannedAt ?? ctx.plannedAt,
                resolvedAt: forwardCtx.resolvedAt ?? ctx.plannedAt,
                currentDuration: forwardCtx.currentDuration ?? 0,
            },
            state,
        );
    } else if (step.setting_async_mode) {
        await continueChain(
            tx,
            {
                ...forwardCtx,
                currentPlannedAt: ctx.plannedAt,
                resolvedAt: ctx.plannedAt,
                currentDuration: effectiveStepDuration(step, ctx.formData),
            },
            state,
        );
    }
}

export async function chooseTaskDoer(
    tx: Client,
    ctx: CascadeContext,
    doerChoice: DoerChoice,
    state: CascadeState,
): Promise<void> {
    const pending = { id: ctx.taskId, completed_at: null, cancelled_at: null };

    if (doerChoice.choice !== 'SKIP') {
        const doerId = doerChoice.choice === 'DOER' ? doerChoice.employee_id : null;
        const firstAssignment = ctx.plannedAt === undefined;
        const scheduledAt =
            ctx.plannedAt ??
            (await computeNextPlannedAt(
                tx,
                ctx.projectId!,
                ctx.step!,
                ctx.previousPlannedAt!,
                ctx.previousResolvedAt!,
                ctx.formData,
                doerId,
            ));
        const result = await tx.chainlistRowTask.updateMany({
            where: pending,
            data: { planned_at: scheduledAt, doer_id: doerId, returned_at: null },
        });
        if (result.count === 0) throw err('Task has already been resolved.', 409);
        const updated = await tx.chainlistRowTask.findUniqueOrThrow({
            where: { id: ctx.taskId },
            select: TASK_SELECT,
        });
        state.updated.push(updated);
        if (firstAssignment) await activateStep(tx, { ...ctx, plannedAt: scheduledAt, chosenDoerId: doerId }, state);
        else queueStepDoerNotification(ctx, state, doerId);
        return;
    }

    const skippedAt = new Date();
    const skipResult = await tx.chainlistRowTask.updateMany({
        where: pending,
        data: { planned_at: null, doer_id: null, cancelled_at: skippedAt, returned_at: null },
    });
    if (skipResult.count === 0) throw err('Task has already been resolved.', 409);
    const skipped = await tx.chainlistRowTask.findUniqueOrThrow({ where: { id: ctx.taskId }, select: TASK_SELECT });
    const step = ctx.step!;
    const action = step.setting_async_mode ? 'CONTINUE_NEXT' : step.setting_skip_action;
    const continuesChain = action === 'CONTINUE_NEXT' || action === 'CONTINUE_JUMP';
    await applyStepAction(
        tx,
        action,
        step.setting_skip_jump_step_id,
        skipped,
        continuesChain
            ? {
                  ...ctx,
                  currentPlannedAt: ctx.previousPlannedAt,
                  resolvedAt: ctx.previousResolvedAt,
                  currentDuration: ctx.previousDuration,
              }
            : { ...ctx, resolvedAt: skippedAt },
        state,
    );
}

export async function resolveLinkStep(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<void> {
    if (state.hopsLeft <= 0) return;
    state.hopsLeft -= 1;

    const isIndependent = ctx.step!.setting_independent_form;

    if (!isIndependent && !ctx.step!.setting_async_mode) {
        await spawnLinkedRow(tx, ctx, state);
        return;
    }

    const completed = await tx.chainlistRowTask.update({
        where: { id: ctx.taskId },
        data: { completed_at: ctx.plannedAt },
        select: TASK_SELECT,
    });
    state.updated.push(completed);

    if (!isIndependent) await spawnLinkedRow(tx, ctx, state);

    await continueChain(
        tx,
        {
            ...ctx,
            currentPlannedAt: ctx.plannedAt,
            resolvedAt: ctx.plannedAt,
            currentDuration: effectiveStepDuration(ctx.step!, ctx.formData),
        },
        state,
    );
}

const patchLinkedRow = (state: CascadeState, taskId: string, rowId: string): void => {
    const matchesInUpdated = state.updated.some((t) => t.id === taskId);
    if (matchesInUpdated) {
        state.updated = state.updated.map((t) => (t.id === taskId ? { ...t, linked_row: { id: rowId } } : t));
        return;
    }

    const patchRowTasks = (row: CascadeRow): CascadeRow => ({
        ...row,
        tasks: row.tasks.map((t) => (t.id === taskId ? { ...t, linked_row: { id: rowId } } : t)),
    });

    if (state.modifiedRow && state.modifiedRow.row.tasks.some((t) => t.id === taskId)) {
        state.modifiedRow = { ...state.modifiedRow, row: patchRowTasks(state.modifiedRow.row) };
        return;
    }

    const newRowIndex = state.newRows.findIndex((nr) => nr.row.tasks.some((t) => t.id === taskId));
    if (newRowIndex !== -1) {
        state.newRows[newRowIndex] = {
            ...state.newRows[newRowIndex]!,
            row: patchRowTasks(state.newRows[newRowIndex]!.row),
        };
    }
};

const FORWARD_UPLOADS_BATCH_SIZE = 25;

async function linkedStartFormData(
    tx: Client,
    ctx: CascadeContext,
    state: CascadeState,
): Promise<Prisma.InputJsonValue> {
    const inherited = ctx.formData as Prisma.InputJsonValue;
    const step = ctx.step!;
    if (!step.setting_forward_uploads || step.position === 0) return inherited;

    const previousTasks = await tx.chainlistRowTask.findMany({
        where: {
            row_id: ctx.rowId!,
            step: { type: 'STEP', position: { lt: step.position } },
        },
        orderBy: { step: { position: 'asc' } },
        select: { attachments: true },
    });
    const files = previousTasks
        .flatMap((task) => (task.attachments as TaskAttachment[] | null) ?? [])
        .filter((file) => file.type === 'photo' || file.type === 'document');
    if (files.length === 0) return inherited;

    const urls = { photo: [] as string[], document: [] as string[] };
    for (let start = 0; start < files.length; start += FORWARD_UPLOADS_BATCH_SIZE) {
        const copies = await Promise.allSettled(
            files.slice(start, start + FORWARD_UPLOADS_BATCH_SIZE).map(async ({ type, url }) => {
                const { filename } = await copyChainlistFile(
                    ctx.projectId!,
                    'steps',
                    type,
                    parseChainlistFilename(url),
                    'forms',
                );
                const copiedUrl = chainlistFileReference(type, filename);
                state.copiedFormFiles.push(copiedUrl);
                return { type, url: copiedUrl };
            }),
        );
        for (const copy of copies) {
            if (copy.status === 'rejected') throw copy.reason;
            urls[copy.value.type].push(copy.value.url);
        }
    }

    const formData = (ctx.formData as FormDataField[] | null) ?? [];
    return [
        ...formData,
        ...(urls.photo.length ? [{ type: 'photos', label: 'Forwarded photos', data: urls.photo }] : []),
        ...(urls.document.length ? [{ type: 'documents', label: 'Forwarded documents', data: urls.document }] : []),
    ];
}

async function spawnLinkedRow(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<void> {
    const carriedOver = await tx.chainlistRow.findUnique({
        where: { row_task_id: ctx.taskId! },
        select: { id: true },
    });
    if (carriedOver) return;

    const targetRow = await tx.pipelineBlueprint.findUnique({
        where: { id: ctx.step!.link_blueprint_id! },
        select: { id: true, name: true, steps: { select: CHAIN_STEP_SELECT, orderBy: { position: 'asc' } } },
    });
    const target = targetRow && withBlueprintStepSettings(targetRow);
    if (!target || target.steps.length === 0) return;

    const linkedRowCount = await tx.chainlistRow.count({
        where: { project_id: ctx.projectId!, blueprint_id: target.id },
    });
    if (linkedRowCount >= MAX_ROWS_PER_PROJECT_BLUEPRINT) {
        throw err('Blueprint entry limit reached.', 409);
    }

    const firstStep = target.steps[0]!;
    const firstPlannedAt = await computeNextPlannedAt(
        tx,
        ctx.projectId!,
        firstStep,
        ctx.plannedAt!,
        ctx.plannedAt!,
        ctx.formData,
    );

    const row = await tx.chainlistRow.create({
        data: {
            project_id: ctx.projectId!,
            blueprint_id: target.id,
            form_data: await linkedStartFormData(tx, ctx, state),
            serial_number: ctx.serialNumber!,
            row_task_id: ctx.taskId,
            tasks: {
                create: target.steps.map((step, i) => ({
                    project_id: ctx.projectId!,
                    blueprint_id: target.id,
                    step_id: step.id,
                    planned_at: i === 0 ? firstPlannedAt : null,
                })),
            },
        },
        select: ROW_SELECT,
    });
    patchLinkedRow(state, ctx.taskId!, row.id);
    state.newRows.push({ project_id: ctx.projectId!, row });
    state.updated.push(...(await propagateStartCardToParents(tx, row)));

    await activateStep(
        tx,
        {
            ...ctx,
            rowId: row.id,
            blueprintId: target.id,
            blueprintName: target.name,
            formData: row.form_data,
            position: firstStep.position,
            step: firstStep,
            taskId: row.tasks[0]!.id,
            plannedAt: firstPlannedAt,
        },
        state,
    );
}

async function completeLinkedRow(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<void> {
    if (state.hopsLeft <= 0) return;

    const row = await tx.chainlistRow.findUnique({
        where: { id: ctx.rowId! },
        select: { row_task_id: true },
    });
    if (!row?.row_task_id) return;

    const parentTaskRow = await tx.chainlistRowTask.findUnique({
        where: { id: row.row_task_id },
        select: {
            id: true,
            row_id: true,
            planned_at: true,
            completed_at: true,
            cancelled_at: true,
            project_id: true,
            blueprint_id: true,
            step: { select: CHAIN_STEP_SELECT },
            row: { select: { form_data: true, serial_number: true } },
            project: { select: { name: true } },
            blueprint: { select: { name: true } },
        },
    });
    const parentTask = parentTaskRow && withTaskStepSettings(parentTaskRow);
    if (!parentTask || parentTask.planned_at === null || parentTask.completed_at || parentTask.cancelled_at) return;

    state.hopsLeft -= 1;

    const completed = await tx.chainlistRowTask.update({
        where: { id: parentTask.id },
        data: { completed_at: ctx.resolvedAt },
        select: TASK_SELECT,
    });
    state.updated.push(completed);

    await continueChain(
        tx,
        {
            rowId: parentTask.row_id,
            position: parentTask.step.position,
            projectId: parentTask.project_id,
            blueprintId: parentTask.blueprint_id,
            projectName: parentTask.project.name,
            blueprintName: parentTask.blueprint.name,
            formData: parentTask.row.form_data,
            serialNumber: parentTask.row.serial_number,
            currentPlannedAt: parentTask.planned_at,
            resolvedAt: ctx.resolvedAt,
            currentDuration: effectiveStepDuration(parentTask.step, parentTask.row.form_data),
        },
        state,
    );
}

async function activateNextTask(
    tx: Client,
    ctx: CascadeContext,
    next: { id: string; planned_at: Date | null; step: CascadeStep },
    state: CascadeState,
): Promise<void> {
    if (next.planned_at !== null) return;
    if (next.step.setting_choose_doer) return;

    const plannedAt = await computeNextPlannedAt(
        tx,
        ctx.projectId!,
        next.step,
        ctx.currentPlannedAt!,
        ctx.resolvedAt!,
        ctx.formData,
    );
    const updatedNext = await tx.chainlistRowTask.update({
        where: { id: next.id },
        data: { planned_at: plannedAt },
        select: TASK_SELECT,
    });
    state.updated.push(updatedNext);

    await activateStep(
        tx,
        { ...ctx, position: next.step.position, step: next.step, taskId: next.id, plannedAt },
        state,
    );
}

export async function continueChain(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<void> {
    const nextRow = await tx.chainlistRowTask.findFirst({
        where: { row_id: ctx.rowId, step: { position: { gt: ctx.position } } },
        orderBy: { step: { position: 'asc' } },
        select: { id: true, planned_at: true, step: { select: CHAIN_STEP_SELECT } },
    });
    const next = nextRow && withTaskStepSettings(nextRow);

    if (!next) {
        await completeLinkedRow(tx, ctx, state);
        return;
    }
    await activateNextTask(tx, ctx, next, state);
}

export async function continueChainToStep(
    tx: Client,
    ctx: CascadeContext,
    targetStepId: string,
    state: CascadeState,
): Promise<void> {
    const nextRow = await tx.chainlistRowTask.findFirst({
        where: { row_id: ctx.rowId, step_id: targetStepId },
        select: { id: true, planned_at: true, step: { select: CHAIN_STEP_SELECT } },
    });
    const next = nextRow && withTaskStepSettings(nextRow);

    if (!next || next.step.position <= ctx.position!) {
        await continueChain(tx, ctx, state);
        return;
    }
    await activateNextTask(tx, ctx, next, state);
}

async function collectPurgedTaskFiles(tx: Client, state: CascadeState, rowId: string, taskIds?: string[]) {
    const tasks = await tx.$queryRaw<{ id: string; attachments: Prisma.JsonValue }[]>`
        SELECT id, attachments FROM "ChainlistRowTask"
        WHERE row_id = ${rowId}
        ${taskIds ? Prisma.sql`AND id = ANY(${taskIds}::text[])` : Prisma.empty}
        ORDER BY id
        FOR UPDATE
    `;
    for (const { attachments } of tasks) {
        for (const attachment of (attachments as TaskAttachment[] | null) ?? []) {
            if (attachment.type !== 'location') state.purgedTaskFileUrls.push(attachment.url);
        }
    }
    const links = await tx.chainlistRowTaskLink.findMany({
        where: { row_task_id: { in: tasks.map(({ id }) => id) } },
        select: { form_data: true },
    });
    state.purgedFormFileUrls.push(...links.flatMap(({ form_data }) => formAttachmentUrls(form_data)));
}

export async function returnToPreviousStep(tx: Client, ctx: CascadeContext, state: CascadeState): Promise<boolean> {
    const rowTasks = await tx.chainlistRowTask.findMany({
        where: { row_id: ctx.rowId!, step: { position: { lte: ctx.position! } } },
        orderBy: { step: { position: 'asc' } },
        select: {
            id: true,
            step: { select: CHAIN_STEP_SELECT },
            linked_row: {
                select: {
                    tasks: {
                        where: { planned_at: { not: null }, completed_at: null, cancelled_at: null },
                        select: { id: true },
                        take: 1,
                    },
                },
            },
        },
    });
    const tasks = rowTasks.map((task) => withTaskStepSettings(task));
    const current = tasks.find((task) => task.step.position === ctx.position);
    const previous = [...tasks]
        .reverse()
        .find((task) => task.step.position < ctx.position! && !task.step.setting_utility_mode);
    if (!current || !previous) return false;

    const resetIds = tasks.filter((task) => task.step.position >= previous.step.position).map((task) => task.id);
    await collectPurgedTaskFiles(tx, state, ctx.rowId!, resetIds);

    const plannedAt = previous.step.setting_choose_doer
        ? null
        : await computeNextPlannedAt(tx, ctx.projectId!, previous.step, ctx.resolvedAt!, ctx.resolvedAt!, ctx.formData);
    await tx.chainlistRowTask.updateMany({
        where: { id: { in: resetIds } },
        data: {
            planned_at: null,
            completed_at: null,
            cancelled_at: null,
            returned_at: null,
            doer_id: null,
            attachments: [],
            remarks: null,
        },
    });
    await tx.chainlistRowTaskLink.deleteMany({ where: { row_task_id: { in: resetIds } } });
    await tx.chainlistRowTask.update({
        where: { id: previous.id },
        data: plannedAt ? { planned_at: plannedAt } : { returned_at: ctx.resolvedAt },
    });
    state.updated.push(
        ...(await tx.chainlistRowTask.findMany({ where: { id: { in: resetIds } }, select: TASK_SELECT })),
    );
    if (!plannedAt) return true;

    const waitsOnLinkedRow =
        previous.step.type === 'LINK' &&
        !previous.step.setting_async_mode &&
        !previous.step.setting_independent_form &&
        previous.linked_row !== null;
    if (waitsOnLinkedRow) {
        if (previous.linked_row!.tasks.length > 0) return true;
        const completed = await tx.chainlistRowTask.update({
            where: { id: previous.id },
            data: { completed_at: plannedAt },
            select: TASK_SELECT,
        });
        state.updated.push(completed);
        await continueChain(
            tx,
            {
                ...ctx,
                position: previous.step.position,
                currentPlannedAt: plannedAt,
                resolvedAt: plannedAt,
                currentDuration: effectiveStepDuration(previous.step, ctx.formData),
            },
            state,
        );
        return true;
    }

    await activateStep(
        tx,
        {
            ...ctx,
            position: previous.step.position,
            step: previous.step,
            taskId: previous.id,
            plannedAt,
        },
        state,
    );
    return true;
}

export async function restartRow(
    tx: Client,
    ctx: CascadeContext,
    mode: 'PURGE' | 'DUPLICATE',
    state: CascadeState,
): Promise<void> {
    const blueprintRow = await tx.pipelineBlueprint.findUnique({
        where: { id: ctx.blueprintId! },
        select: { steps: { select: CHAIN_STEP_SELECT, orderBy: { position: 'asc' } } },
    });
    const blueprint = blueprintRow && withBlueprintStepSettings(blueprintRow);
    if (!blueprint || blueprint.steps.length === 0) return;

    const firstStep = blueprint.steps[0]!;
    const firstPlannedAt = await computeNextPlannedAt(
        tx,
        ctx.projectId!,
        firstStep,
        ctx.resolvedAt!,
        ctx.resolvedAt!,
        ctx.formData,
    );

    let row: CascadeRow;
    if (mode === 'PURGE') {
        const linkedChildren = await tx.chainlistRow.findMany({
            where: { row_task: { row_id: ctx.rowId! } },
            select: { id: true, row_task: { select: { step_id: true } } },
        });
        await collectPurgedTaskFiles(tx, state, ctx.rowId!);

        await tx.chainlistRowTask.deleteMany({ where: { row_id: ctx.rowId } });
        await tx.chainlistRowTask.createMany({
            data: blueprint.steps.map((step, i) => ({
                row_id: ctx.rowId!,
                project_id: ctx.projectId!,
                blueprint_id: ctx.blueprintId!,
                step_id: step.id,
                planned_at: i === 0 ? firstPlannedAt : null,
            })),
        });

        if (linkedChildren.length > 0) {
            const rebuilt = await tx.chainlistRowTask.findMany({
                where: { row_id: ctx.rowId! },
                select: { id: true, step_id: true },
            });
            const rebuiltByStepId = new Map(rebuilt.map((t) => [t.step_id, t.id]));

            for (const child of linkedChildren) {
                const carriedToId = child.row_task ? rebuiltByStepId.get(child.row_task.step_id) : undefined;
                if (carriedToId) {
                    await tx.chainlistRow.update({ where: { id: child.id }, data: { row_task_id: carriedToId } });
                }
            }
        }

        row = (await tx.chainlistRow.findUnique({ where: { id: ctx.rowId! }, select: ROW_SELECT }))!;
        state.modifiedRow = { project_id: ctx.projectId!, row };
    } else {
        const [{ _max }, duplicateRowCount] = await Promise.all([
            tx.chainlistRow.aggregate({
                where: { project_id: ctx.projectId!, blueprint_id: ctx.blueprintId! },
                _max: { serial_number: true },
            }),
            tx.chainlistRow.count({ where: { project_id: ctx.projectId!, blueprint_id: ctx.blueprintId! } }),
        ]);
        if (duplicateRowCount >= MAX_ROWS_PER_PROJECT_BLUEPRINT) {
            throw err('Blueprint entry limit reached.', 409);
        }
        const duplicatedFormData = await duplicateFormDataFiles(ctx.projectId!, state, ctx.formData);
        row = await tx.chainlistRow.create({
            data: {
                project_id: ctx.projectId!,
                blueprint_id: ctx.blueprintId!,
                form_data: duplicatedFormData,
                serial_number: (_max.serial_number ?? 0) + 1,
                tasks: {
                    create: blueprint.steps.map((step, i) => ({
                        project_id: ctx.projectId!,
                        blueprint_id: ctx.blueprintId!,
                        step_id: step.id,
                        planned_at: i === 0 ? firstPlannedAt : null,
                    })),
                },
            },
            select: ROW_SELECT,
        });
        state.newRows.push({ project_id: ctx.projectId!, row });
        state.updated.push(...(await propagateStartCardToParents(tx, row)));
    }

    const firstTask = row.tasks.find((t) => t.step_id === firstStep.id)!;

    await activateStep(
        tx,
        {
            ...ctx,
            rowId: row.id,
            serialNumber: row.serial_number,
            formData: row.form_data,
            position: firstStep.position,
            step: firstStep,
            taskId: firstTask.id,
            plannedAt: firstPlannedAt,
        },
        state,
    );
}

export async function applyStepAction(
    tx: Client,
    action: StepAction | undefined,
    jumpStepId: string | null | undefined,
    task: CascadeTask,
    ctx: CascadeContext,
    state: CascadeState,
): Promise<void> {
    if (action === 'CONTINUE_NEXT') {
        state.updated.push(task);
        await continueChain(tx, ctx, state);
    } else if (action === 'CONTINUE_JUMP') {
        state.updated.push(task);
        if (jumpStepId) await continueChainToStep(tx, ctx, jumpStepId, state);
        else await continueChain(tx, ctx, state);
    } else if (action === 'PREVIOUS_PURGE') {
        if (!(await returnToPreviousStep(tx, ctx, state))) state.updated.push(task);
    } else if (action === 'RESTART_PURGE') {
        await restartRow(tx, ctx, 'PURGE', state);
    } else if (action === 'RESTART_DUPLICATE') {
        state.updated.push(task);
        await restartRow(tx, ctx, 'DUPLICATE', state);
    } else {
        state.updated.push(task);
    }
}
