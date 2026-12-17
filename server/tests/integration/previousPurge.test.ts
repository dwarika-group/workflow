import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import Module from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { prisma } from 'config/database.config';
import { assignTaskDoer, resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { addBlueprintStep, reorderBlueprintSteps } from 'modules/pipelines/blueprints/blueprints.service';
import { withStepSettings } from 'util/settings.util';
import type { TaskAttachment } from 'util/storage.util';
import {
    createScope,
    createBlueprint,
    createProject,
    createRow,
    pickEmployees,
    replaceAttachments,
    taskAttachmentsOf,
    taskStates,
    formRecords,
} from '../fixtures';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const LAZY_PROJECTS_SERVICE = 'modules/pipelines/projects/projects.service';

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;

let scope = createScope();
const createdFiles: string[] = [];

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
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

const ago = (ms: number) => new Date(Date.now() - ms);

const startRow = async (blueprint: { id: string; steps: { id: string }[] }, label: string, resolvedUpTo: number) => {
    const project = await createProject(scope, blueprint.id, label);
    const row = await createRow(
        project.id,
        blueprint.id,
        blueprint.steps.map((s) => s.id),
        (i) =>
            i < resolvedUpTo
                ? { planned: ago(4 * HOUR), completed: ago(3 * HOUR) }
                : i === resolvedUpTo
                  ? { planned: ago(HOUR) }
                  : {},
    );
    return { ...row, project_id: project.id };
};

const sendBackToChooseDoerStep = async (label: string) => {
    const [doer] = await pickEmployees(1);
    const blueprint = await createBlueprint(
        scope,
        label,
        [{}, { chooseDoer: true }, { yes: 'PREVIOUS_PURGE' }],
        doer!.id,
    );
    const row = await startRow(blueprint, label, 2);
    await prisma.chainlistRowTask.update({ where: { id: row.tasks[1]!.id }, data: { doer_id: doer!.id } });
    await resolveTaskSubmission(row.tasks[2]!.id, 'COMPLETED', doer!.id);
    return { doer: doer!, row };
};

const chooseDoerState = (taskId: string) =>
    prisma.chainlistRowTask.findUniqueOrThrow({
        where: { id: taskId },
        select: { planned_at: true, completed_at: true, cancelled_at: true, doer_id: true, returned_at: true },
    });

const storedActions = async (stepId: string) => {
    const step = withStepSettings(
        await prisma.pipelineBlueprintStep.findUniqueOrThrow({ where: { id: stepId }, include: { settings: true } }),
    );
    return { yes: step.setting_yes_action, no: step.setting_no_action };
};

describe('Previous (Purge)', () => {
    it('sends a sync previous step back with a fresh planned time and leaves this step waiting', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'previous sync', [{}, { yes: 'PREVIOUS_PURGE' }, {}], doer!.id);
        const row = await startRow(blueprint, 'previous sync', 1);
        await prisma.chainlistRowTask.updateMany({
            where: { id: { in: [row.tasks[0]!.id, row.tasks[1]!.id] } },
            data: { remarks: 'first attempt' },
        });

        const before = Date.now();
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', doer!.id);
        const after = Date.now();

        const [previous, current, next] = await taskStates(row.id);
        expect(previous!.completed_at).toBeNull();
        expect(previous!.planned_at!.getTime()).toBeGreaterThanOrEqual(before + HOUR);
        expect(previous!.planned_at!.getTime()).toBeLessThanOrEqual(after + HOUR);
        expect(current).toMatchObject({ planned_at: null, completed_at: null, cancelled_at: null });
        expect(next).toMatchObject({ planned_at: null, completed_at: null });
        const remarks = await prisma.chainlistRowTask.findMany({
            where: { row_id: row.id, remarks: { not: null } },
            select: { id: true },
        });
        expect(remarks).toEqual([]);
    });

    it('gives this step a fresh planned time when the previous step is async', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(
            scope,
            'previous async',
            [{ async: true }, { no: 'PREVIOUS_PURGE' }],
            doer!.id,
        );
        const row = await startRow(blueprint, 'previous async', 1);

        await resolveTaskSubmission(row.tasks[1]!.id, 'CANCELLED', doer!.id);

        const [previous, current] = await taskStates(row.id);
        expect(previous!.completed_at).toBeNull();
        expect(previous!.planned_at).not.toBeNull();
        expect(current!.cancelled_at).toBeNull();
        expect(current!.planned_at!.getTime()).toBe(previous!.planned_at!.getTime() + HOUR);
    });

    it('resets the previous and current steps and purges every utility step between them', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(
            scope,
            'previous utility',
            [{}, {}, { utility: true }, { yes: 'PREVIOUS_PURGE' }, {}],
            doer!.id,
        );
        const row = await startRow(blueprint, 'previous utility', 3);
        const metadata = await Promise.all(
            row.tasks.map(async ({ id, step_id }, index) => {
                const type = index % 2 === 0 ? 'photo' : 'document';
                const filename = `${String(randomInt(1e13)).padStart(13, '0')}${Date.now()}.${type === 'photo' ? 'webp' : 'pdf'}`;
                const filePath = path.join(
                    __dirname,
                    '../../uploads/chainlists',
                    row.project_id,
                    blueprint.id,
                    step_id,
                    type === 'photo' ? 'photos' : 'documents',
                    filename,
                );
                createdFiles.push(filePath);
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
                fs.writeFileSync(filePath, 'step upload');
                const attachments: TaskAttachment[] = [
                    { type, name: filename },
                    { type: 'location', lat: 22.57, lng: 88.36, city: 'Kolkata', area: 'Salt Lake' },
                ];
                const data = { remarks: 'first attempt' };
                await prisma.chainlistRowTask.update({
                    where: { id },
                    data: {
                        ...data,
                        attachments: replaceAttachments(attachments),
                        doer_id: doer!.id,
                        returned_at: ago(5 * HOUR),
                        ...(index === 2 ? { completed_at: null, cancelled_at: ago(2 * HOUR) } : {}),
                    },
                });
                return { id, filePath, data, attachments };
            }),
        );

        await resolveTaskSubmission(row.tasks[3]!.id, 'COMPLETED', doer!.id);

        const [earlier, previous, utility, current] = await taskStates(row.id);
        expect(earlier!.completed_at).not.toBeNull();
        expect(previous).toMatchObject({ planned_at: expect.any(Date), completed_at: null });
        expect(utility).toMatchObject({ planned_at: null, completed_at: null });
        expect(current).toMatchObject({ planned_at: null, completed_at: null });

        await drainFileDeletions();
        for (const [index, { id, filePath, data, attachments }] of metadata.entries()) {
            const affected = index >= 1 && index <= 3;
            const task = await prisma.chainlistRowTask.findUniqueOrThrow({
                where: { id },
                select: {
                    remarks: true,
                    doer_id: true,
                    returned_at: true,
                    completed_at: true,
                    cancelled_at: true,
                },
            });
            if (affected) {
                expect(task).toEqual({
                    remarks: null,
                    doer_id: null,
                    returned_at: null,
                    completed_at: null,
                    cancelled_at: null,
                });
            } else {
                expect(task).toMatchObject({ ...data, doer_id: doer!.id, returned_at: expect.any(Date) });
            }
            expect(await taskAttachmentsOf(id)).toEqual(affected ? [] : attachments);
            expect(fs.existsSync(filePath)).toBe(!affected);
        }
    });

    it('passes a finished sync link again at once and gives this step a fresh planned time', async () => {
        const [doer] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'previous link child', [{}], doer!.id);
        const parent = await createBlueprint(
            scope,
            'previous link parent',
            [{ type: 'LINK', linkBlueprintId: child.id }, { yes: 'PREVIOUS_PURGE' }],
            doer!.id,
        );
        scope.blueprintIds.unshift(scope.blueprintIds.pop()!);
        const row = await startRow(parent, 'previous link', 1);
        const childProject = await prisma.chainlistRow.findUniqueOrThrow({
            where: { id: row.id },
            select: { project_id: true },
        });
        const writeUpload = (folder: string[], filename: string) => {
            const filePath = path.join(
                __dirname,
                '../../uploads/chainlists',
                childProject.project_id,
                ...folder,
                'documents',
                filename,
            );
            createdFiles.push(filePath);
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, 'form upload');
            return filePath;
        };
        const formUploads = ['snapshot', 'child'].map(() => {
            const filename = `${String(randomInt(1e13)).padStart(13, '0')}${Date.now()}.pdf`;
            return {
                filePath: writeUpload([parent.id, parent.steps[0]!.id], filename),
                file: { type: 'document', name: filename },
            };
        });
        const [snapshot, shared] = formUploads;
        const childCopy = writeUpload([child.id], shared!.file.name);
        await prisma.chainlistRowTaskLink.create({
            data: {
                row_task_id: row.tasks[0]!.id,
                records: formRecords([
                    { type: 'documents', label: 'Link files', data: [snapshot!.file, shared!.file] },
                ]),
            },
        });
        await prisma.chainlistRow.create({
            data: {
                project_id: childProject.project_id,
                blueprint_id: child.id,
                serial_number: 1,
                records: formRecords([{ type: 'documents', label: 'Child file', data: [shared!.file] }]),
                row_task_id: row.tasks[0]!.id,
                tasks: {
                    create: [
                        {
                            project_id: childProject.project_id,
                            blueprint_id: child.id,
                            step_id: child.steps[0]!.id,
                            planned_at: ago(4 * HOUR),
                            completed_at: ago(3 * HOUR),
                        },
                    ],
                },
            },
        });

        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', doer!.id);

        const [link, current] = await taskStates(row.id);
        expect(link!.completed_at).not.toBeNull();
        expect(current!.completed_at).toBeNull();
        expect(current!.planned_at).not.toBeNull();
        expect(await prisma.chainlistRow.count({ where: { row_task_id: row.tasks[0]!.id } })).toBe(1);
        expect(await prisma.chainlistRowTaskLink.findUnique({ where: { row_task_id: row.tasks[0]!.id } })).toBeNull();
        await drainFileDeletions();
        expect(fs.existsSync(snapshot!.filePath)).toBe(false);
        expect(fs.existsSync(shared!.filePath)).toBe(false);
        expect(fs.existsSync(childCopy)).toBe(true);
    });

    it('clears the doer of a Choose Doer step so it has to be chosen again', async () => {
        const before = Date.now();
        const { doer, row } = await sendBackToChooseDoerStep('previous choose');
        const after = Date.now();

        const returned = await chooseDoerState(row.tasks[1]!.id);
        expect(returned).toMatchObject({ planned_at: null, completed_at: null, cancelled_at: null, doer_id: null });
        expect(returned.returned_at!.getTime()).toBeGreaterThanOrEqual(before);
        expect(returned.returned_at!.getTime()).toBeLessThanOrEqual(after);
        const [, , current] = await taskStates(row.id);
        expect(current).toMatchObject({ planned_at: null, completed_at: null });

        await assignTaskDoer(row.tasks[1]!.id, { choice: 'DOER', employee_id: doer.id }, doer.id);

        const chosen = await chooseDoerState(row.tasks[1]!.id);
        expect(chosen).toMatchObject({ doer_id: doer.id, returned_at: null });
        expect(chosen.planned_at!.getTime()).toBe(returned.returned_at!.getTime() + HOUR);
    });

    it('plans the next step from the send-back when the doer choice is skipped', async () => {
        const { doer, row } = await sendBackToChooseDoerStep('previous choose skip');
        const { returned_at } = await chooseDoerState(row.tasks[1]!.id);

        await assignTaskDoer(row.tasks[1]!.id, { choice: 'SKIP' }, doer.id);

        const skipped = await chooseDoerState(row.tasks[1]!.id);
        expect(skipped).toMatchObject({ planned_at: null, doer_id: null, returned_at: null });
        expect(skipped.cancelled_at).not.toBeNull();
        const [, , next] = await taskStates(row.id);
        expect(next!.planned_at!.getTime()).toBe(returned_at!.getTime() + HOUR);
    });

    it('behaves like Stop when there is no earlier step to go back to', async () => {
        const [doer] = await pickEmployees(1);
        const blueprint = await createBlueprint(scope, 'previous first', [{ yes: 'PREVIOUS_PURGE' }, {}], doer!.id);
        const row = await startRow(blueprint, 'previous first', 0);

        await resolveTaskSubmission(row.tasks[0]!.id, 'COMPLETED', doer!.id);

        const [first, second] = await taskStates(row.id);
        expect(first!.completed_at).not.toBeNull();
        expect(second!.planned_at).toBeNull();
    });

    it('is not kept on the first step when a step is added there or swapped into it', async () => {
        const [doer] = await pickEmployees(1);
        const empty = await createBlueprint(scope, 'previous add first', [], doer!.id);
        const added = await addBlueprintStep(empty.id, {
            type: 'STEP',
            doer_ids: [doer!.id],
            name: 'Previous purge first step test',
            color: null,
            duration: 60,
            setting_yes_action: 'PREVIOUS_PURGE',
            setting_no_action: 'PREVIOUS_PURGE',
        } as never);
        expect(await storedActions(added.step.id)).toEqual({ yes: 'CONTINUE_NEXT', no: 'STOP' });

        const blueprint = await createBlueprint(
            scope,
            'previous swap first',
            [{}, { yes: 'PREVIOUS_PURGE', no: 'PREVIOUS_PURGE' }],
            doer!.id,
        );
        const order = blueprint.steps.map(({ id }) => id);
        await reorderBlueprintSteps(blueprint.id, order[0]!, order[1]!, order, 'swap');
        expect(await storedActions(blueprint.steps[1]!.id)).toEqual({ yes: 'CONTINUE_NEXT', no: 'STOP' });
    });
});
