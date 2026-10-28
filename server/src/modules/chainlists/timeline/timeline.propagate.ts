import type { Prisma } from '@prisma/client';
import {
    INDEPENDENT_SCHEMA_ROWS_SELECT,
    STEP_SETTING_TYPE,
    isIndependentSchemaStep,
    stepFlagIs,
} from 'util/settings.util';
import { TASK_SELECT } from './timeline.constants';

type Client = Prisma.TransactionClient;

export type PropagatedTask = Prisma.ChainlistRowTaskGetPayload<{ select: typeof TASK_SELECT }>;

interface FormDataItem {
    type: string;
    label: string;
    data: string | string[];
}

export interface StartCardSnapshot {
    id: string;
    project_id: string;
    blueprint_id: string;
    serial_number: number;
    form_data: Prisma.JsonValue;
}

const asFormDataItems = (value: Prisma.JsonValue | null | undefined): FormDataItem[] =>
    Array.isArray(value) ? (value as unknown as FormDataItem[]) : [];

const mergeStartCardFormData = (
    existing: Prisma.JsonValue | null,
    incoming: Prisma.JsonValue | null,
): FormDataItem[] => {
    const byLabel = new Map(asFormDataItems(existing).map((item) => [item.label, item]));

    for (const item of asFormDataItems(incoming)) {
        const current = byLabel.get(item.label);

        if (item.type === 'number') {
            const addend = Number(item.data);
            const validAddend = Number.isFinite(addend) ? addend : 0;
            const base = current && current.type === 'number' ? Number(current.data) : 0;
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
    items.map((item) => (item.type === 'number' ? { ...item, data: String(-(Number(item.data) || 0)) } : item));

const PARENT_TASK_SELECT = { id: true, step_id: true, link: { select: { form_data: true } } };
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

const propagateDelta = async (
    tx: Client,
    blueprintId: string,
    projectId: string,
    serialNumber: number,
    delta: FormDataItem[],
): Promise<PropagatedTask[]> => {
    const linkSteps = await tx.pipelineBlueprintStep.findMany({
        where: {
            type: 'LINK',
            link_blueprint_id: blueprintId,
            ...stepFlagIs(STEP_SETTING_TYPE.INDEPENDENT_SCHEMA, true),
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
                parentTask.link?.form_data ?? null,
                delta as unknown as Prisma.JsonValue,
            );
            const formData = nextFormData as unknown as Prisma.InputJsonValue;

            const task = await tx.chainlistRowTask.update({
                where: { id: parentTask.id },
                data: {
                    link: {
                        upsert: { create: { form_data: formData }, update: { form_data: formData } },
                    },
                },
                select: TASK_SELECT,
            });
            updated.push(task);
        }

        updated.push(...(await propagateDelta(tx, step.blueprint_id, projectId, serialNumber, delta)));
    }

    return updated;
};

export const propagateStartCardToParents = async (tx: Client, row: StartCardSnapshot): Promise<PropagatedTask[]> => {
    const linkStepRows = await tx.pipelineBlueprintStep.findMany({
        where: { type: 'LINK', link_blueprint_id: row.blueprint_id },
        select: { id: true, blueprint_id: true, settings: INDEPENDENT_SCHEMA_ROWS_SELECT },
    });
    const linkSteps = linkStepRows.map((step) => ({
        id: step.id,
        blueprint_id: step.blueprint_id,
        setting_independent_schema: isIndependentSchemaStep(step),
    }));
    if (linkSteps.length === 0) return [];

    const delta = asFormDataItems(row.form_data);
    const updated: PropagatedTask[] = [];
    const tasksByStep = await findParentTasksByStep(tx, linkSteps, row.project_id, row.serial_number);

    for (const step of linkSteps) {
        const parentTasks = tasksByStep.get(step.id) ?? [];
        if (parentTasks.length === 0) continue;

        for (const parentTask of parentTasks) {
            const nextFormData = step.setting_independent_schema
                ? mergeStartCardFormData(parentTask.link?.form_data ?? null, row.form_data)
                : [];
            const formData = nextFormData as unknown as Prisma.InputJsonValue;

            const task = await tx.chainlistRowTask.update({
                where: { id: parentTask.id },
                data: {
                    link: {
                        upsert: { create: { form_data: formData }, update: { form_data: formData } },
                    },
                },
                select: TASK_SELECT,
            });
            updated.push(task);
        }

        if (step.setting_independent_schema) {
            updated.push(...(await propagateDelta(tx, step.blueprint_id, row.project_id, row.serial_number, delta)));
        }
    }

    return updated;
};

export const reverseStartCardFromParents = (
    tx: Client,
    row: Pick<StartCardSnapshot, 'project_id' | 'blueprint_id' | 'serial_number' | 'form_data'>,
): Promise<PropagatedTask[]> => {
    const delta = negateNumberFields(asFormDataItems(row.form_data));
    return propagateDelta(tx, row.blueprint_id, row.project_id, row.serial_number, delta);
};
