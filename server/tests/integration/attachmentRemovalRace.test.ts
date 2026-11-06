import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { removeRowAttachment, removeTaskAttachment } from 'modules/chainlists/chainlists.service';
import { createScope, pickEmployees, createBlueprint, createProject, createRow } from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');
const FILE_COUNT = 5;

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

const storePhotos = (folder: 'tasks' | 'form', count: number) =>
    Array.from({ length: count }, (_, i) => {
        const filename = `${String(1000000000000 + i)}${Date.now()}.webp`;
        const file = path.join(CHAINLISTS_DIR, folder, 'photos', filename);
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
        const stored = storePhotos('tasks', FILE_COUNT);
        const urls = stored.map(
            ({ filename }) => `/api/v1/chainlists/project/${project.id}/task/${taskId}/upload/photo/${filename}/show`,
        );
        await prisma.chainlistRowTask.update({
            where: { id: taskId },
            data: { attachments: urls.map((url) => ({ url, type: 'photo' })) },
        });

        const results = await Promise.allSettled(urls.map((url) => removeTaskAttachment(taskId, 'photo', url)));

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        const task = await prisma.chainlistRowTask.findUniqueOrThrow({ where: { id: taskId } });
        expect(task.attachments).toEqual([]);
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
                `/api/v1/chainlists/project/${project.id}/blueprint/${bp.id}/form/upload/photo/${filename}/show`,
        );
        await prisma.chainlistRow.update({
            where: { id: row.id },
            data: { form_data: [{ type: 'photos', label: 'Photos', data: urls }] },
        });

        const results = await Promise.allSettled(urls.map((url) => removeRowAttachment(row.id, 'photo', url)));

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        const saved = await prisma.chainlistRow.findUniqueOrThrow({ where: { id: row.id } });
        expect(saved.form_data).toEqual([{ type: 'photos', label: 'Photos', data: [] }]);
        expect(stored.filter(({ file }) => fs.existsSync(file))).toEqual([]);
    });

    it('treats removing a file that is already gone as done', async () => {
        const { project, row } = await setUpRow('remove-twice');
        const taskId = row.tasks[0]!.id;
        const [kept, removed] = storePhotos('tasks', 2).map(
            ({ filename }) => `/api/v1/chainlists/project/${project.id}/task/${taskId}/upload/photo/${filename}/show`,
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

        await removeTaskAttachment(taskId, 'photo', removed!);
        const again = await removeTaskAttachment(taskId, 'photo', removed!);

        expect(again.task.attachments).toEqual([{ url: kept, type: 'photo' }]);
    });
});
