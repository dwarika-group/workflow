import { FORM_RECORD_SELECT, toFormDataJson, writeFormRecords, type FormRecord } from 'util/formRecord.util';
import type { Prisma } from '@prisma/client';
import { INDEPENDENT_FORM_ROWS_SELECT, STEP_SETTING_TYPE, isIndependentFormStep, stepFlagIs } from 'util/settings.util';
import { copyChainlistFiles, formAttachmentFiles, locateChainlistFiles } from 'util/storage.util';
import { formRecordFiles } from 'util/formRecord.util';
import type { ChainlistFile, ChainlistFolder, LocatedChainlistFile } from 'util/storage.util';
import { TASK_SELECT } from './timeline.constants';

type Client = Prisma.TransactionClient;

export type PropagatedTask = Prisma.ChainlistRowTaskGetPayload<{ select: typeof TASK_SELECT }>;

interface FormDataItem {
    type: string;
    label: string;
    data: string | string[] | ChainlistFile[];
}

export interface SnapshotFileChanges {
    copiedFiles: LocatedChainlistFile[];
    purgedFiles: LocatedChainlistFile[];
}

export interface StartCardSnapshot {
    id: string;
    project_id: string;
    blueprint_id: string;
    serial_number: number;
    records: readonly FormRecord[];
}

const asFormDataItems = (value: Prisma.JsonValue | null | undefined): FormDataItem[] =>
    Array.isArray(value) ? (value as unknown as FormDataItem[]) : [];

const numberFromFormData = (value: FormDataItem['data']): number =>
    typeof value === 'string' ? Number(value) : Number.NaN;

const mergeStartCardFormData = (
    existing: Prisma.JsonValue | null,
    incoming: Prisma.JsonValue | null,
): FormDataItem[] => {
    const byLabel = new Map(asFormDataItems(existing).map((item) => [item.label, item]));

    for (const item of asFormDataItems(incoming)) {
        if (item.type === 'serial') continue;
        const current = byLabel.get(item.label);

        if (item.type === 'number') {
            const addend = numberFromFormData(item.data);
            const validAddend = Number.isFinite(addend) ? addend : 0;
            const base = current && current.type === 'number' ? numberFromFormData(current.data) : 0;
            const validBase = Number.isFinite(base) ? base : 0;
            if (!current || current.type === 'number') {
                byLabel.set(item.label, { ...item, data: String(validBase + validAddend) });
            }
            continue;
        }

        if (!current) byLabel.set(item.label, item);
    }

    return Array.from(byLabel.values());
};

const negateNumberFields = (items: FormDataItem[]): FormDataItem[] =>
    items.map((item) =>
        item.type === 'number' ? { ...item, data: String(-(numberFromFormData(item.data) || 0)) } : item,
    );

const PARENT_TASK_SELECT = {
    id: true,
    project_id: true,
    blueprint_id: true,
    step_id: true,
    link: { select: { id: true, records: FORM_RECORD_SELECT } },
};
type ParentTask = Prisma.ChainlistRowTaskGetPayload<{ select: typeof PARENT_TASK_SELECT }>;

const findParentTasksByStep = async (
    tx: Client,
    steps: { id: string; blueprint_id: string }[],
    projectId: string,
    serialNumber: number,
): Promise<Map<string, ParentTask[]>> => {
    const tasks = await tx.chainlistRowTask.findMany({
        where: {
            OR: steps.map((step) => ({
                step_id: step.id,
                row: { project_id: projectId, blueprint_id: step.blueprint_id, serial_number: serialNumber },
            })),
        },
        select: PARENT_TASK_SELECT,
    });

    const byStep = new Map<string, ParentTask[]>();
    for (const task of tasks) {
        const list = byStep.get(task.step_id);
        if (list) list.push(task);
        else byStep.set(task.step_id, [task]);
    }
    return byStep;
};

const syncSnapshotFiles = async (
    source: ChainlistFolder,
    parentTask: ParentTask,
    nextFormData: FormDataItem[],
    changes: SnapshotFileChanges,
): Promise<void> => {
    const target = {
        projectId: parentTask.project_id,
        blueprintId: parentTask.blueprint_id,
        stepId: parentTask.step_id,
    };
    const previous = formRecordFiles(parentTask.link?.records);
    const next = formAttachmentFiles(nextFormData);
    const previousNames = new Set(previous.map(({ name }) => name));
    const nextNames = new Set(next.map(({ name }) => name));
    const gained = next.filter(({ name }) => !previousNames.has(name));
    const dropped = previous.filter(({ name }) => !nextNames.has(name));
    if (gained.length > 0) await copyChainlistFiles(source, target, gained, changes.copiedFiles);
    changes.purgedFiles.push(...locateChainlistFiles(target, dropped));
};

const writeParentLinkFormData = async (
    tx: Client,
    source: ChainlistFolder,
    parentTask: ParentTask,
    nextFormData: FormDataItem[],
    changes: SnapshotFileChanges,
) => {
    await syncSnapshotFiles(source, parentTask, nextFormData, changes);
    const link =
        parentTask.link ??
        (await tx.chainlistRowTaskLink.create({
            data: { row_task_id: parentTask.id },
            select: { id: true, records: FORM_RECORD_SELECT },
        }));
    await writeFormRecords(tx, { link_id: link.id }, link.records, nextFormData);
    return tx.chainlistRowTask.update({
        where: { id: parentTask.id },
        data: { updated_at: new Date() },
        select: TASK_SELECT,
    });
};

const propagateDelta = async (
    tx: Client,
    source: ChainlistFolder,
    blueprintId: string,
    projectId: string,
    serialNumber: number,
    delta: FormDataItem[],
    changes: SnapshotFileChanges,
): Promise<PropagatedTask[]> => {
    const linkSteps = await tx.pipelineBlueprintStep.findMany({
        where: {
            type: 'LINK',
            link_blueprint_id: blueprintId,
            ...stepFlagIs(STEP_SETTING_TYPE.INDEPENDENT_FORM, true),
        },
        select: { id: true, blueprint_id: true },
    });
    if (linkSteps.length === 0) return [];

    const updated: PropagatedTask[] = [];
    const tasksByStep = await findParentTasksByStep(tx, linkSteps, projectId, serialNumber);

    for (const step of linkSteps) {
        const parentTasks = tasksByStep.get(step.id) ?? [];
        if (parentTasks.length === 0) continue;

        for (const parentTask of parentTasks) {
            const nextFormData = mergeStartCardFormData(
                toFormDataJson(parentTask.link?.records),
                delta as unknown as Prisma.JsonValue,
            );
            updated.push(await writeParentLinkFormData(tx, source, parentTask, nextFormData, changes));
        }

        updated.push(...(await propagateDelta(tx, source, step.blueprint_id, projectId, serialNumber, delta, changes)));
    }

    return updated;
};

export const propagateStartCardToParents = async (
    tx: Client,
    row: StartCardSnapshot,
    changes: SnapshotFileChanges,
): Promise<PropagatedTask[]> => {
    const linkStepRows = await tx.pipelineBlueprintStep.findMany({
        where: { type: 'LINK', link_blueprint_id: row.blueprint_id },
        select: { id: true, blueprint_id: true, settings: INDEPENDENT_FORM_ROWS_SELECT },
    });
    const linkSteps = linkStepRows.map((step) => ({
        id: step.id,
        blueprint_id: step.blueprint_id,
        setting_independent_form: isIndependentFormStep(step),
    }));
    if (linkSteps.length === 0) return [];

    const delta = asFormDataItems(toFormDataJson(row.records));
    const source = { projectId: row.project_id, blueprintId: row.blueprint_id };
    const updated: PropagatedTask[] = [];
    const tasksByStep = await findParentTasksByStep(tx, linkSteps, row.project_id, row.serial_number);

    for (const step of linkSteps) {
        const parentTasks = tasksByStep.get(step.id) ?? [];
        if (parentTasks.length === 0) continue;

        for (const parentTask of parentTasks) {
            const nextFormData = step.setting_independent_form
                ? mergeStartCardFormData(toFormDataJson(parentTask.link?.records), toFormDataJson(row.records))
                : [];
            updated.push(await writeParentLinkFormData(tx, source, parentTask, nextFormData, changes));
        }

        if (step.setting_independent_form) {
            updated.push(
                ...(await propagateDelta(
                    tx,
                    source,
                    step.blueprint_id,
                    row.project_id,
                    row.serial_number,
                    delta,
                    changes,
                )),
            );
        }
    }

    return updated;
};

export const reverseStartCardFromParents = (
    tx: Client,
    row: Pick<StartCardSnapshot, 'project_id' | 'blueprint_id' | 'serial_number' | 'records'>,
    changes: SnapshotFileChanges,
): Promise<PropagatedTask[]> => {
    const delta = negateNumberFields(asFormDataItems(toFormDataJson(row.records)));
    const source = { projectId: row.project_id, blueprintId: row.blueprint_id };
    return propagateDelta(tx, source, row.blueprint_id, row.project_id, row.serial_number, delta, changes);
};
