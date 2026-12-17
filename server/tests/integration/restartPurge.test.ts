import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { randomInt } from 'node:crypto';
import { prisma } from 'config/database.config';
import { invalidateLeave } from 'util/office.util';
import { toZonedDateKey } from 'util/timezone.util';
import { resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import {
    createScope,
    createEmployee,
    pickEmployees,
    createBlueprint,
    createProject,
    createRow,
    taskStates,
    replaceAttachments,
} from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

it.each(['PREVIOUS_PURGE', 'RESTART_PURGE'])('reschedules %s past leave for eligible project doers', async (action) => {
    const employee = await createEmployee(scope, 'purge eligible');
    const excluded = await createEmployee(scope, 'purge excluded');
    const blueprint = await createBlueprint(
        scope,
        action,
        [{ doerIds: [employee.id, excluded.id] }, { yes: action }],
        employee.id,
    );
    await prisma.pipelineBlueprintStep.update({
        where: { id: blueprint.steps[0]!.id },
        data: {
            settings: { updateMany: { where: { name: 'EXAMINE_TIMETABLE' }, data: { status_bool: true } } },
        },
    });
    const project = await createProject(scope, blueprint.id, action);
    await prisma.pipelineProject.update({
        where: { id: project.id },
        data: { doer_mode: 'BLACKLIST', doer_list: { create: { doer_id: excluded.id } } },
    });
    const day = new Date('2099-11-17T00:00:00Z');
    const leave = await prisma.timetableLeave.create({
        data: { employee_id: employee.id, date: day, status: 'LEAVE', note: 'Purge test' },
    });
    try {
        await invalidateLeave(employee.id);
        const row = await createRow(
            project.id,
            blueprint.id,
            blueprint.steps.map(({ id }) => id),
            (i) => ({
                planned: day,
                completed: i === 0 ? day : null,
            }),
        );
        vi.setSystemTime(new Date('2099-11-17T09:00:00Z'));
        await resolveTaskSubmission(row.tasks[1]!.id, 'COMPLETED', employee.id);
        const [reassigned] = await taskStates(row.id);
        expect(reassigned?.planned_at).toBeInstanceOf(Date);
        expect(toZonedDateKey(reassigned!.planned_at!)).toBe('2099-11-18');
    } finally {
        vi.useRealTimers();
        await prisma.timetableLeave.delete({ where: { id: leave.id } });
        await invalidateLeave(employee.id);
    }
});

describe('RESTART_PURGE', () => {
    it('rebuilds the row it runs on, clearing every prior resolution', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(scope, 'purge-local', [{}, {}, { no: 'RESTART_PURGE' }, {}, {}], emp!.id);
        const project = await createProject(scope, bp.id, 'purge-local');
        const now = Date.now();
        const row = await createRow(
            project.id,
            bp.id,
            bp.steps.map((s) => s.id),
            (i) => ({
                planned: i <= 2 ? new Date(now - (3 - i) * 3600000) : null,
                completed: i <= 1 ? new Date(now - (3 - i) * 3600000 + 600000) : null,
            }),
        );

        await resolveTaskSubmission(row.tasks[2]!.id, 'CANCELLED', emp!.id);

        const after = await taskStates(row.id);
        expect(after[0]!.planned_at).not.toBeNull();
        expect(after.every((t) => t.completed_at === null && t.cancelled_at === null)).toBe(true);
        expect(after.slice(1).every((t) => t.planned_at === null)).toBe(true);
        expect(after.map((t) => t.id)).not.toEqual(row.tasks.map((t) => t.id));
    });

    it('treats a LINK step as a barrier: the child row keeps its progress and is not orphaned or duplicated', async () => {
        const [emp] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'purge-child', [{}, {}], emp!.id);
        const parent = await createBlueprint(
            scope,
            'purge-parent',
            [{}, { type: 'LINK', linkBlueprintId: child.id }, { no: 'RESTART_PURGE' }],
            emp!.id,
        );
        const project = await createProject(scope, parent.id, 'purge-parent');
        const now = Date.now();
        const parentRow = await createRow(
            project.id,
            parent.id,
            parent.steps.map((s) => s.id),
            (i) => ({
                planned: new Date(now - (3 - i) * 3600000),
                completed: i <= 1 ? new Date(now - (3 - i) * 3600000 + 600000) : null,
            }),
        );

        const linkTask = parentRow.tasks[1]!;
        const childRow = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: child.id,
                serial_number: 1,
                row_task_id: linkTask.id,
                tasks: {
                    create: child.steps.map((s, i) => ({
                        project_id: project.id,
                        blueprint_id: child.id,
                        step_id: s.id,
                        planned_at: new Date(now - 3600000),
                        completed_at: i === 0 ? new Date(now - 3000000) : null,
                    })),
                },
            },
            select: { id: true },
        });

        await resolveTaskSubmission(parentRow.tasks[2]!.id, 'CANCELLED', emp!.id);

        const childRows = await prisma.chainlistRow.findMany({
            where: { blueprint_id: child.id },
            select: { id: true, row_task_id: true, tasks: { select: { completed_at: true } } },
        });

        expect(childRows).toHaveLength(1);
        expect(childRows[0]!.id).toBe(childRow.id);
        expect(childRows[0]!.row_task_id).not.toBeNull();
        expect(childRows[0]!.tasks.filter((t) => t.completed_at !== null)).toHaveLength(1);
    });

    it('does not ripple upward: purging a child row leaves the parent row untouched', async () => {
        const [emp] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'ripple-child', [{}, {}, { no: 'RESTART_PURGE' }], emp!.id);
        const parent = await createBlueprint(
            scope,
            'ripple-parent',
            [{}, { type: 'LINK', linkBlueprintId: child.id }, {}],
            emp!.id,
        );
        const project = await createProject(scope, parent.id, 'ripple-parent');
        const now = Date.now();
        const parentRow = await createRow(
            project.id,
            parent.id,
            parent.steps.map((s) => s.id),
            (i) => ({
                planned: new Date(now - (3 - i) * 3600000),
                completed: i <= 1 ? new Date(now - (3 - i) * 3600000 + 600000) : null,
            }),
        );
        const childRow = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: child.id,
                serial_number: 1,
                row_task_id: parentRow.tasks[1]!.id,
                tasks: {
                    create: child.steps.map((s, i) => ({
                        project_id: project.id,
                        blueprint_id: child.id,
                        step_id: s.id,
                        planned_at: new Date(now - 3600000),
                        completed_at: i <= 1 ? new Date(now - 3000000) : null,
                    })),
                },
            },
            select: { id: true, tasks: { select: { id: true }, orderBy: { step: { position: 'asc' } } } },
        });

        const parentBefore = await taskStates(parentRow.id);
        await resolveTaskSubmission(childRow.tasks[2]!.id, 'CANCELLED', emp!.id);
        const parentAfter = await taskStates(parentRow.id);

        expect(parentAfter).toEqual(parentBefore);
    });

    it('deletes every step upload and clears remarks and locations when it rebuilds the row', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(scope, 'purge-attachment', [{}, {}, { no: 'RESTART_PURGE' }, {}], emp!.id);
        const project = await createProject(scope, bp.id, 'purge-attachment');

        const now = Date.now();
        const row = await createRow(
            project.id,
            bp.id,
            bp.steps.map(({ id }) => id),
            (index) => ({
                planned: index <= 2 ? new Date(now - (3 - index) * 3600000) : null,
                completed: index < 2 ? new Date(now - (3 - index) * 3600000 + 600000) : null,
            }),
        );

        const files = await Promise.all(
            row.tasks.map(async ({ id, step_id }, index) => {
                const type = index % 2 === 0 ? 'photo' : 'document';
                const filename = `${String(randomInt(1e13)).padStart(13, '0')}${Date.now()}.${type === 'photo' ? 'webp' : 'pdf'}`;
                const filePath = path.join(
                    CHAINLISTS_DIR,
                    project.id,
                    bp.id,
                    step_id,
                    type === 'photo' ? 'photos' : 'documents',
                    filename,
                );
                createdFiles.push(filePath);
                fs.mkdirSync(path.dirname(filePath), { recursive: true });
                fs.writeFileSync(filePath, 'step upload');
                await prisma.chainlistRowTask.update({
                    where: { id },
                    data: {
                        remarks: 'first attempt',
                        doer_id: emp!.id,
                        returned_at: new Date(now - 5000),
                        ...(index === 3 ? { cancelled_at: new Date(now - 5000) } : {}),
                        attachments: replaceAttachments([
                            { type, name: filename },
                            { type: 'location', lat: 22.57, lng: 88.36, city: 'Kolkata', area: 'Salt Lake' },
                        ]),
                    },
                });
                return filePath;
            }),
        );

        await resolveTaskSubmission(row.tasks[2]!.id, 'CANCELLED', emp!.id);

        const restarted = await prisma.chainlistRowTask.findMany({
            where: { row_id: row.id },
            select: {
                remarks: true,
                attachments: true,
                doer_id: true,
                returned_at: true,
                completed_at: true,
                cancelled_at: true,
            },
        });
        expect(restarted).toEqual(
            bp.steps.map(() => ({
                remarks: null,
                attachments: [],
                doer_id: null,
                returned_at: null,
                completed_at: null,
                cancelled_at: null,
            })),
        );
        await drainFileDeletions();
        for (const file of files) expect(fs.existsSync(file)).toBe(false);
    });
});
