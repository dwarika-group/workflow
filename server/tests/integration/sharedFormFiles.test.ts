import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { prisma } from 'config/database.config';
import { removeFormAttachment } from 'modules/chainlists/chainlists.service';
import { queueChainlistFileDeletions } from 'util/storage.util';
import { enqueueFileDeletions } from 'util/fileDeletionQueue.util';
import { redis } from 'config/cache.config';
import { DELETION_QUEUE, REFERENCE_SQL, convertFileDeletions } from '../../src/scripts/convertFileDeletions';
import { moveRedisKeys } from '../../src/scripts/moveRedisKeys';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { createScope, createEmployee, createBlueprint, createProject, formRecords, rowFormData } from '../fixtures';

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
const photo = (name: string) => ({ type: 'photo' as const, name });

const setup = async (label: string) => {
    const employee = await createEmployee(scope, label);
    const blueprint = await createBlueprint(scope, label, [{}], employee.id);
    const project = await createProject(scope, blueprint.id, label);
    const name = photoName();
    const formData = [{ label: 'Photos', type: 'photos', data: [photo(name)] }];
    const entry = (serial: number) =>
        prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: blueprint.id,
                serial_number: serial,
                records: formRecords(formData),
            },
            select: { id: true },
        });
    return {
        blueprint,
        project,
        name,
        entry,
        folder: { projectId: project.id, blueprintId: blueprint.id },
        key: `chainlists/${project.id}/${blueprint.id}/photos/${name}`,
    };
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
        const form = [{ label: 'Photos', type: 'photos', data: [photo(name)] }];
        const reference = await prisma.chainlistRow.create({
            data: { project_id: other.id, blueprint_id: blueprint.id, serial_number: 1, records: formRecords(form) },
        });

        const updated = await removeFormAttachment(project.id, blueprint.id, 'photo', name);
        expect(updated.map(({ id }) => id).sort()).toEqual([first.id, second.id].sort());
        expect(updated.map(({ form_data }) => form_data)).toEqual([[], []]);
        expect(await rowFormData(reference.id)).toEqual(form);
        await drainFileDeletions();
        const otherKey = `chainlists/${other.id}/${blueprint.id}/photos/${name}`;
        expect(deleted).toContain(key);
        expect(deleted).not.toContain(otherKey);

        await expect(removeFormAttachment(project.id, blueprint.id, 'photo', name)).resolves.toEqual([]);
        await removeFormAttachment(other.id, blueprint.id, 'photo', name);
        await drainFileDeletions();
        expect(deleted).toContain(otherKey);
    });

    it('keeps a link snapshot photo only in the step folder that still shows it', async () => {
        const { blueprint, project, name, folder, key } = await setup('link card');
        const stepId = blueprint.steps[0]!.id;
        const holder = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: blueprint.id,
                serial_number: 1,
                tasks: { create: { project_id: project.id, blueprint_id: blueprint.id, step_id: stepId } },
            },
            select: { tasks: { select: { id: true } } },
        });
        await prisma.chainlistRowTaskLink.create({
            data: {
                row_task_id: holder.tasks[0]!.id,
                records: formRecords([{ label: 'Photos', type: 'photos', data: [photo(name)] }]),
            },
        });
        const stepKey = `chainlists/${project.id}/${blueprint.id}/${stepId}/photos/${name}`;

        await queueChainlistFileDeletions([{ ...folder, stepId, ...photo(name) }]);
        await drainFileDeletions();
        expect(deleted).not.toContain(stepKey);

        await queueChainlistFileDeletions([{ ...folder, ...photo(name) }]);
        await drainFileDeletions();
        expect(deleted).toContain(key);
    });

    it('ignores rows of another blueprint that use the same name', async () => {
        const { project, name, folder, key } = await setup('other blueprint');
        const employee = await createEmployee(scope, 'other blueprint doer');
        const other = await createBlueprint(scope, 'other blueprint copy', [{}], employee.id);
        await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: other.id,
                serial_number: 1,
                records: formRecords([{ label: 'Photos', type: 'photos', data: [photo(name)] }]),
            },
        });

        await queueChainlistFileDeletions([{ ...folder, ...photo(name) }]);
        await drainFileDeletions();
        expect(deleted).toContain(key);
    });

    it('converts deletions queued in the old format during the release', async () => {
        const { project, name, entry } = await setup('old queued jobs');
        await entry(1);
        const usedKey = `chainlists/${project.id}/forms/photos/${name}`;
        const unusedName = photoName();
        const unusedKey = `chainlists/${project.id}/forms/photos/${unusedName}`;
        const plainKey = `chainlists/tasks/photos/${name}`;
        const oldJob = (key: string, formFilename: string) =>
            JSON.stringify({ id: key, backend: 'blob', key, path: '/unused', formFilename, projectId: project.id });
        await redis.zadd(DELETION_QUEUE, 0, oldJob(usedKey, name), 0, oldJob(unusedKey, unusedName));
        await enqueueFileDeletions([{ key: plainKey, path: '/unused' }]);

        const isReferenced = async (filename: string, projectId: string | null) =>
            (await prisma.$queryRawUnsafe<unknown[]>(REFERENCE_SQL, filename, projectId)).length > 0;
        expect(await convertFileDeletions(redis, isReferenced)).toEqual({ jobs: 2, dropped: 1, rewritten: 1 });
        expect(await convertFileDeletions(redis, isReferenced)).toEqual({ jobs: 0, dropped: 0, rewritten: 0 });
        await moveRedisKeys(redis, true);

        await drainFileDeletions();
        expect(deleted).not.toContain(usedKey);
        expect(deleted).toEqual(expect.arrayContaining([unusedKey, plainKey]));
    });

    it('deletes a photo nobody uses any more', async () => {
        const { name, folder, key } = await setup('unused file');

        await queueChainlistFileDeletions([{ ...folder, ...photo(name) }]);

        await drainFileDeletions();
        expect(deleted).toContain(key);
    });
});
