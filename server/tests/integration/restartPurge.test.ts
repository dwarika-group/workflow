import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { createScope, pickEmployees, createBlueprint, createProject, createRow, taskStates } from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

describe('RESTART_PURGE', () => {
    it('rebuilds the row it runs on, clearing every prior resolution', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(
            scope,
            'purge-local',
            [{}, {}, { no: 'RESTART_PURGE' }, {}, {}],
            emp!.id,
        );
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
                form_data: [],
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
                form_data: [],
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

    it('deletes the attachment files of every task it purges', async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(scope, 'purge-attachment', [{}, {}, { no: 'RESTART_PURGE' }], emp!.id);
        const project = await createProject(scope, bp.id, 'purge-attachment');

        const filename = `test-purge-${Date.now()}.webp`;
        const filePath = path.join(CHAINLISTS_DIR, 'tasks/photos', filename);
        createdFiles.push(filePath);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, 'fake image data');

        const now = Date.now();
        const row = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: bp.id,
                serial_number: 1,
                form_data: [],
                tasks: {
                    create: bp.steps.map((s, i) => ({
                        project_id: project.id,
                        blueprint_id: bp.id,
                        step_id: s.id,
                        planned_at: new Date(now - (3 - i) * 3600000),
                        completed_at: i <= 1 ? new Date(now - (3 - i) * 3600000 + 600000) : null,
                        attachments:
                            i === 1
                                ? [{ type: 'photo', url: `/api/v1/chainlists/task/x/upload/photo/${filename}/show` }]
                                : undefined,
                    })),
                },
            },
            select: { tasks: { select: { id: true }, orderBy: { step: { position: 'asc' } } } },
        });

        await resolveTaskSubmission(row.tasks[2]!.id, 'CANCELLED', emp!.id);

        expect(fs.existsSync(filePath)).toBe(false);
    });
});
