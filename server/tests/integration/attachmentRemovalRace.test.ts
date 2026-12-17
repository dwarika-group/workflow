import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { removeFormAttachment, removeTaskAttachment } from 'modules/chainlists/chainlists.service';
import { resolveChainlistFile } from 'util/storage.util';
import type { ChainlistFolder } from 'util/storage.util';
import {
    createScope,
    pickEmployees,
    createBlueprint,
    createProject,
    createRow,
    replaceAttachments,
    taskAttachmentsOf,
    replaceFormRecords,
    rowFormData,
} from '../fixtures';

const FILE_COUNT = 5;

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
    await scope.cleanup();
    scope = createScope();
});

const storePhotos = (folder: ChainlistFolder, count: number) =>
    Array.from({ length: count }, (_, i) => {
        const filename = `${String(1000000000000 + i)}${Date.now()}.webp`;
        const file = resolveChainlistFile(folder, 'photo', filename).path;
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
    const stepFolder = { projectId: project.id, blueprintId: bp.id, stepId: bp.steps[0]!.id };
    const formFolder = { projectId: project.id, blueprintId: bp.id };
    return { bp, project, row, stepFolder, formFolder };
};

describe('removing several files at once', () => {
    it('removes every step file when the removals land together', async () => {
        const { project, row, stepFolder } = await setUpRow('remove-task-files');
        const taskId = row.tasks[0]!.id;
        const stored = storePhotos(stepFolder, FILE_COUNT);
        const urls = stored.map(({ filename }) => ({ type: 'photo' as const, name: filename }));
        await prisma.chainlistRowTask.update({
            where: { id: taskId },
            data: { attachments: replaceAttachments(urls) },
        });

        await expect(removeTaskAttachment(row.id, taskId, 'photo', stored[0]!.filename)).rejects.toMatchObject({
            code: 404,
        });
        const results = await Promise.allSettled(
            stored.map(({ filename }) => removeTaskAttachment(project.id, taskId, 'photo', filename)),
        );

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        expect(await taskAttachmentsOf(taskId)).toEqual([]);
        expect(stored.every(({ file }) => fs.existsSync(file))).toBe(true);
        await drainFileDeletions();
        expect(stored.filter(({ file }) => fs.existsSync(file))).toEqual([]);
    });

    it('removes every form photo of an entry when the removals land together', async () => {
        const { bp, project, row, formFolder } = await setUpRow('remove-form-files');
        await prisma.pipelineBlueprint.update({
            where: { id: bp.id },
            data: { form: [{ type: 'photos', label: 'Photos' }] },
        });
        const stored = storePhotos(formFolder, FILE_COUNT);
        const urls = stored.map(({ filename }) => ({ type: 'photo', name: filename }));
        await prisma.chainlistRow.update({
            where: { id: row.id },
            data: { records: replaceFormRecords([{ type: 'photos', label: 'Photos', data: urls }]) },
        });

        await expect(removeFormAttachment(bp.id, bp.id, 'photo', stored[0]!.filename)).resolves.toEqual([]);
        await expect(removeFormAttachment(project.id, project.id, 'photo', stored[0]!.filename)).resolves.toEqual([]);
        const results = await Promise.allSettled(
            stored.map(({ filename }) => removeFormAttachment(project.id, bp.id, 'photo', filename)),
        );

        expect(results.map((r) => r.status)).toEqual(urls.map(() => 'fulfilled'));
        expect(await rowFormData(row.id)).toEqual([]);
        expect(stored.every(({ file }) => fs.existsSync(file))).toBe(true);
        await drainFileDeletions();
        expect(stored.filter(({ file }) => fs.existsSync(file))).toEqual([]);
    });

    it('treats removing a file that is already gone as done', async () => {
        const { project, row, stepFolder } = await setUpRow('remove-twice');
        const taskId = row.tasks[0]!.id;
        const [kept, removed] = storePhotos(stepFolder, 2).map(({ filename }) => filename);
        await prisma.chainlistRowTask.update({
            where: { id: taskId },
            data: {
                attachments: replaceAttachments([
                    { type: 'photo', name: kept! },
                    { type: 'photo', name: removed! },
                ]),
            },
        });

        await removeTaskAttachment(project.id, taskId, 'photo', removed!);
        const again = await removeTaskAttachment(project.id, taskId, 'photo', removed!);

        expect(again?.task.attachments).toEqual([{ type: 'photo', name: kept }]);
    });
});
