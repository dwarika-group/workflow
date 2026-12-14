import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { removeFormAttachment, removeTaskAttachment } from 'modules/chainlists/chainlists.service';
import { parseChainlistFilename, resolveChainlistFile } from 'util/storage.util';
import { createScope, pickEmployees, createBlueprint, createProject, createRow } from '../fixtures';

const FILE_COUNT = 5;

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

const storePhotos = (category: 'task' | 'form', count: number) =>
    Array.from({ length: count }, (_, i) => {
        const filename = `${String(1000000000000 + i)}${Date.now()}.webp`;
        const file = resolveChainlistFile(category, 'photo', filename).path;
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, 'photo');
        createdFiles.push(file);
        return { filename, file };
    });

const setUpRow = async (label: string) => {
    const [emp] = await pickEmployees(1);
    const bp = await createBlueprint(scope, label, [{}, {}], emp!.id);
    const project = await createProject(scope, bp.id, label);
    const row = await createRow(
        project.id,
        bp.id,
        bp.steps.map((s) => s.id),
        (i) => ({ planned: i === 0 ? new Date() : null, completed: null }),
    );
    return { bp, project, row };
};

describe('removing several files at once', () => {
    it('removes every step file when the removals land together', async () => {
        const { project, row } = await setUpRow('remove-task-files');
        const taskId = row.tasks[0]!.id;
        const stored = storePhotos('task', FILE_COUNT);
        const urls = stored.map(
            ({ filename }) =>
                `/api/v1/chainlists/projects/${project.id}/tasks/${taskId}/uploads/photo/${filename}/show`,
        );
        await prisma.chainlistRowTask.update({
            where: { id: taskId },
            data: { attachments: urls.map((url) => ({ url, type: 'photo' })) },
        });

        await expect(removeTaskAttachment(row.id, taskId, 'photo', stored[0]!.filename)).rejects.toMatchObject({
            code: 404,
        });
        const results = await Promise.allSettled(
            stored.map(({ filename }) => removeTaskAttachment(project.id, taskId, 'photo', filename)),
        );

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        const task = await prisma.chainlistRowTask.findUniqueOrThrow({ where: { id: taskId } });
        expect(task.attachments).toEqual([]);
        expect(stored.every(({ file }) => fs.existsSync(file))).toBe(true);
        await drainFileDeletions();
        expect(stored.filter(({ file }) => fs.existsSync(file))).toEqual([]);
    });

    it('removes every form photo of an entry when the removals land together', async () => {
        const { bp, project, row } = await setUpRow('remove-form-files');
        await prisma.pipelineBlueprint.update({
            where: { id: bp.id },
            data: { form: [{ type: 'photos', label: 'Photos' }] },
        });
        const stored = storePhotos('form', FILE_COUNT);
        const urls = stored.map(
            ({ filename }) =>
                `/api/v1/chainlists/projects/${project.id}/blueprints/${bp.id}/form/uploads/photo/${filename}/show`,
        );
        await prisma.chainlistRow.update({
            where: { id: row.id },
            data: { form_data: [{ type: 'photos', label: 'Photos', data: urls }] },
        });

        await expect(removeFormAttachment(bp.id, bp.id, 'photo', stored[0]!.filename)).resolves.toEqual([]);
        await expect(removeFormAttachment(project.id, project.id, 'photo', stored[0]!.filename)).resolves.toEqual([]);
        const results = await Promise.allSettled(
            stored.map(({ filename }) => removeFormAttachment(project.id, bp.id, 'photo', filename)),
        );

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        const saved = await prisma.chainlistRow.findUniqueOrThrow({ where: { id: row.id } });
        expect(saved.form_data).toEqual([{ type: 'photos', label: 'Photos', data: [] }]);
        expect(stored.every(({ file }) => fs.existsSync(file))).toBe(true);
        await drainFileDeletions();
        expect(stored.filter(({ file }) => fs.existsSync(file))).toEqual([]);
    });

    it('treats removing a file that is already gone as done', async () => {
        const { project, row } = await setUpRow('remove-twice');
        const taskId = row.tasks[0]!.id;
        const [kept, removed] = storePhotos('task', 2).map(
            ({ filename }) =>
                `/api/v1/chainlists/projects/${project.id}/tasks/${taskId}/uploads/photo/${filename}/show`,
        );
        await prisma.chainlistRowTask.update({
            where: { id: taskId },
            data: {
                attachments: [
                    { url: kept, type: 'photo' },
                    { url: removed, type: 'photo' },
                ],
            },
        });

        await removeTaskAttachment(project.id, taskId, 'photo', parseChainlistFilename(removed!));
        const again = await removeTaskAttachment(project.id, taskId, 'photo', parseChainlistFilename(removed!));

        expect(again?.task.attachments).toEqual([{ url: kept, type: 'photo' }]);
    });
});
