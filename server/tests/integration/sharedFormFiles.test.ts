import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { removeFormAttachment } from 'modules/chainlists/chainlists.service';
import { queueChainlistFileDeletions } from 'util/storage.util';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { createScope, createEmployee, createBlueprint, createProject } from '../fixtures';

const deleted = vi.hoisted(() => [] as string[]);

vi.mock('config/storage.config', () => ({
    blob: {
        del: async (key: string) => {
            deleted.push(key);
        },
    },
}));

let scope = createScope();
afterEach(async () => {
    deleted.length = 0;
    await scope.cleanup();
    scope = createScope();
});

const photoName = () => `${String(Math.floor(Math.random() * 1e13)).padStart(13, '0')}${Date.now()}.webp`;
const photoUrl = (projectId: string, blueprintId: string, name: string) =>
    `/api/v1/chainlists/projects/${projectId}/blueprints/${blueprintId}/form/uploads/photo/${name}/show`;

const setup = async (label: string) => {
    const employee = await createEmployee(scope, label);
    const blueprint = await createBlueprint(scope, label, [{}], employee.id);
    const project = await createProject(scope, blueprint.id, label);
    const name = photoName();
    const formData = [{ label: 'Photos', type: 'photos', data: [photoUrl(project.id, blueprint.id, name)] }];
    const entry = (serial: number) =>
        prisma.chainlistRow.create({
            data: { project_id: project.id, blueprint_id: blueprint.id, serial_number: serial, form_data: formData },
            select: { id: true },
        });
    return { blueprint, project, name, entry, key: `chainlists/forms/photos/${name}` };
};

describe('form files shared by linked entries', () => {
    it('keeps a photo while another entry still shows it, and deletes it with the last one', async () => {
        const { entry, key } = await setup('shared files');
        const parent = await entry(1);
        const child = await entry(2);

        await removeRow(child.id);
        await drainFileDeletions();
        expect(deleted).not.toContain(key);

        await removeRow(parent.id);
        await drainFileDeletions();
        expect(deleted).toContain(key);
    });

    it('removes matching references within the form and keeps files used by another project', async () => {
        const { blueprint, project, name, entry, key } = await setup('scoped form files');
        const first = await entry(1);
        const second = await entry(2);
        const other = await createProject(scope, blueprint.id, 'other form references');
        const form = [{ label: 'Photos', type: 'photos', data: [photoUrl(project.id, blueprint.id, name)] }];
        const reference = await prisma.chainlistRow.create({
            data: { project_id: other.id, blueprint_id: blueprint.id, serial_number: 1, form_data: form },
        });

        const updated = await removeFormAttachment(project.id, blueprint.id, 'photo', name);
        expect(updated.map(({ id }) => id).sort()).toEqual([first.id, second.id].sort());
        expect(updated.map(({ form_data }) => form_data)).toEqual([
            [{ label: 'Photos', type: 'photos', data: [] }],
            [{ label: 'Photos', type: 'photos', data: [] }],
        ]);
        expect((await prisma.chainlistRow.findUniqueOrThrow({ where: { id: reference.id } })).form_data).toEqual(form);
        await drainFileDeletions();
        expect(deleted).not.toContain(key);

        await expect(removeFormAttachment(project.id, blueprint.id, 'photo', name)).resolves.toEqual([]);
        await removeFormAttachment(other.id, blueprint.id, 'photo', name);
        await drainFileDeletions();
        expect(deleted).toContain(key);
    });

    it('keeps a photo that a parent card still shows from its linked entry', async () => {
        const { blueprint, project, name, key } = await setup('link card');
        const holder = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: blueprint.id,
                serial_number: 1,
                form_data: [],
                tasks: {
                    create: { project_id: project.id, blueprint_id: blueprint.id, step_id: blueprint.steps[0]!.id },
                },
            },
            select: { tasks: { select: { id: true } } },
        });
        await prisma.chainlistRowTaskLink.create({
            data: {
                row_task_id: holder.tasks[0]!.id,
                form_data: [{ label: 'Photos', type: 'photos', data: [photoUrl(project.id, blueprint.id, name)] }],
            },
        });

        await queueChainlistFileDeletions('form', [photoUrl(project.id, blueprint.id, name)]);
        await drainFileDeletions();
        expect(deleted).not.toContain(key);
    });

    it('deletes a photo nobody uses any more', async () => {
        const { project, blueprint, name, key } = await setup('unused file');

        await queueChainlistFileDeletions('form', [photoUrl(project.id, blueprint.id, name)]);

        await drainFileDeletions();
        expect(deleted).toContain(key);
    });
});
