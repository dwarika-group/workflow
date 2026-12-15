import { drainFileDeletions } from '../drainFileDeletions';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import {
    addTaskAttachments,
    removeFormAttachment,
    removeTaskAttachment,
    resolveTaskSubmission,
} from 'modules/chainlists/chainlists.service';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';
import { addBlueprintStep, importBlueprintFamily } from 'modules/pipelines/blueprints/blueprints.service';
import { iImport, iStepCreate, iStepUpdate } from 'modules/pipelines/blueprints/blueprints.validation';
import type { ImportBody } from 'modules/pipelines/blueprints/blueprints.validation';
import {
    chainlistFileReference,
    formAttachmentUrls,
    parseChainlistFilename,
    resolveChainlistFile,
} from 'util/storage.util';
import { createBlueprint, createProject, createRow, createScope, pickEmployees } from '../fixtures';

let scope = createScope();
const files = new Set<string>();

afterEach(async () => {
    const rows = await prisma.chainlistRow.findMany({ where: { project_id: { in: scope.projectIds } } });
    for (const { project_id, url } of rows.flatMap((row) =>
        formAttachmentUrls(row.form_data).map((url) => ({ project_id: row.project_id, url })),
    )) {
        const filename = parseChainlistFilename(url);
        files.add(
            resolveChainlistFile(project_id, 'forms', filename.endsWith('.pdf') ? 'document' : 'photo', filename).path,
        );
    }
    await Promise.all([...files].map((file) => fs.rm(file, { force: true })));
    files.clear();
    await scope.cleanup();
    scope = createScope();
});

const linkSettings = { type: 'LINK', name: 'Forward uploads link step', color: null, formula_data: null } as const;
const importForm = [{ type: 'text', label: 'Name', min: 1, max: 50, required: true }];

const setup = async (forwardUploads: boolean, asyncMode: boolean) => {
    const [employee] = await pickEmployees(1);
    const host = await createBlueprint(scope, 'forward uploads host', [{}, {}, {}], employee!.id);
    const target = await createBlueprint(scope, 'forward uploads target', [{}], employee!.id);
    const { step: link } = await addBlueprintStep(host.id, {
        ...linkSettings,
        link_blueprint_id: target.id,
        setting_independent_form: false,
        setting_forward_uploads: forwardUploads,
        setting_async_mode: asyncMode,
    });
    expect(link.setting_forward_uploads).toBe(forwardUploads);
    const project = await createProject(scope, host.id, 'forward uploads');
    const row = await createRow(project.id, host.id, [...host.steps.map((step) => step.id), link.id], (index) => ({
        planned: index < 3 ? new Date() : null,
        completed: index < 2 ? new Date() : null,
    }));
    const [first, second, action, linkTask] = row.tasks;
    return {
        employee: employee!,
        host,
        target,
        project,
        row,
        first: first!,
        second: second!,
        action: action!,
        linkTask: linkTask!,
    };
};

const store = async (projectId: string, category: 'forms' | 'steps', type: 'photo' | 'document', contents: string) => {
    const name = `${randomInt(10 ** 13)
        .toString()
        .padStart(13, '0')}${Date.now()}.${type === 'photo' ? 'webp' : 'pdf'}`;
    const { path: file } = resolveChainlistFile(projectId, category, type, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
    files.add(file);
    return { name, file };
};

const taskUploadUrl = (projectId: string, taskId: string, type: 'photo' | 'document', filename: string) =>
    `/api/v1/chainlists/projects/${projectId}/tasks/${taskId}/uploads/${type}/${filename}/show`;

describe('Forward Uploads on a Link step', () => {
    it.each([
        { forwardUploads: true, asyncMode: false },
        { forwardUploads: true, asyncMode: true },
        { forwardUploads: false, asyncMode: false },
    ])(
        'spawns the child with forwarding=$forwardUploads and async=$asyncMode',
        async ({ forwardUploads, asyncMode }) => {
            const { employee, target, project, row, first, second, action, linkTask } = await setup(
                forwardUploads,
                asyncMode,
            );
            const photo = await store(project.id, 'steps', 'photo', 'step photo');
            const document = await store(project.id, 'steps', 'document', 'step document');
            const inherited = await store(project.id, 'forms', 'photo', 'start form photo');
            const photoUrl = taskUploadUrl(project.id, first.id, 'photo', photo.name);
            const documentUrl = taskUploadUrl(project.id, second.id, 'document', document.name);
            const inheritedUrl = chainlistFileReference('photo', inherited.name);
            const startForm = [
                { type: 'text', label: 'Name', data: 'Start form text' },
                { type: 'photos', label: 'Start form photos', data: [inheritedUrl] },
            ];
            await prisma.chainlistRow.update({ where: { id: row.id }, data: { form_data: startForm } });
            await prisma.chainlistRowTask.update({
                where: { id: first.id },
                data: {
                    attachments: [
                        { type: 'photo', url: photoUrl },
                        { type: 'location', lat: 1, lng: 2 },
                    ],
                },
            });
            await prisma.chainlistRowTask.update({
                where: { id: second.id },
                data: { attachments: [{ type: 'document', url: documentUrl }] },
            });

            const result = await resolveTaskSubmission(action.id, 'COMPLETED', employee.id);
            const child = await prisma.chainlistRow.findUniqueOrThrow({ where: { row_task_id: linkTask.id } });
            expect(child.blueprint_id).toBe(target.id);
            expect(result.newRows.map(({ row }) => row.form_data)).toEqual([child.form_data]);
            if (!forwardUploads) {
                expect(child.form_data).toEqual(startForm);
                return;
            }

            const urls = formAttachmentUrls(child.form_data);
            expect(urls).toHaveLength(3);
            const [, childPhotoUrl, childDocumentUrl] = urls;
            expect(child.form_data).toEqual([
                ...startForm,
                { type: 'photos', label: 'Forwarded photos', data: [childPhotoUrl] },
                { type: 'documents', label: 'Forwarded documents', data: [childDocumentUrl] },
            ]);
            for (const [type, url, source, contents] of [
                ['photo', childPhotoUrl!, photo, 'step photo'],
                ['document', childDocumentUrl!, document, 'step document'],
            ] as const) {
                const filename = parseChainlistFilename(url);
                expect(filename).not.toBe(source.name);
                expect(url).toBe(chainlistFileReference(type, filename));
                expect(await fs.readFile(resolveChainlistFile(project.id, 'forms', type, filename).path, 'utf8')).toBe(
                    contents,
                );
            }

            await removeTaskAttachment(project.id, first.id, 'photo', parseChainlistFilename(photoUrl));
            await prisma.pipelineBlueprintStepSetting.update({
                where: { step_id_name: { step_id: first.step_id, name: 'FILE_UPLOAD' } },
                data: { status_enum: 'OPTIONAL' },
            });
            const buffer = await sharp({ create: { width: 1, height: 1, channels: 3, background: 'blue' } })
                .webp()
                .toBuffer();
            const replacement = await addTaskAttachments(
                first.id,
                [{ buffer } as Express.Multer.File],
                'photo',
                employee.id,
            );
            const replacementPhoto = (replacement.task.attachments as TaskAttachment[]).find(
                (attachment) => attachment.type === 'photo',
            )!;
            const replacementFile = resolveChainlistFile(
                project.id,
                'steps',
                'photo',
                parseChainlistFilename(replacementPhoto.url),
            );
            files.add(replacementFile.path);
            expect(await prisma.chainlistRow.findUnique({ where: { id: child.id } })).toMatchObject({
                form_data: child.form_data,
            });

            await removeRow(row.id);
            expect(await prisma.chainlistRow.findUnique({ where: { id: row.id } })).toBeNull();
            expect(await prisma.chainlistRow.findUnique({ where: { id: child.id } })).toMatchObject({
                row_task_id: null,
                form_data: child.form_data,
            });
            await drainFileDeletions();
            await expect(fs.access(replacementFile.path)).rejects.toMatchObject({ code: 'ENOENT' });
            await expect(fs.access(document.file)).rejects.toMatchObject({ code: 'ENOENT' });
            const copiedPhoto = resolveChainlistFile(
                project.id,
                'forms',
                'photo',
                parseChainlistFilename(childPhotoUrl!),
            );
            const copiedDocument = resolveChainlistFile(
                project.id,
                'forms',
                'document',
                parseChainlistFilename(childDocumentUrl!),
            );
            expect(await fs.readFile(copiedPhoto.path, 'utf8')).toBe('step photo');
            expect(await fs.readFile(copiedDocument.path, 'utf8')).toBe('step document');
            const [updated] = await removeFormAttachment(
                project.id,
                target.id,
                'photo',
                parseChainlistFilename(childPhotoUrl!),
            );
            expect(formAttachmentUrls(updated!.form_data)).toEqual([inheritedUrl, childDocumentUrl]);
            await drainFileDeletions();
            await expect(fs.access(copiedPhoto.path)).rejects.toMatchObject({ code: 'ENOENT' });
            expect(await fs.readFile(inherited.file, 'utf8')).toBe('start form photo');
        },
    );

    it('rolls back the link and removes partial copies when a source file is missing', async () => {
        const { employee, project, first, action, linkTask } = await setup(true, false);
        const photo = await store(project.id, 'steps', 'photo', 'step photo');
        const missing = await store(project.id, 'steps', 'photo', 'deleted photo');
        await fs.rm(missing.file);
        const formDir = path.dirname(resolveChainlistFile(project.id, 'forms', 'photo', photo.name).path);
        await fs.mkdir(formDir, { recursive: true });
        const before = (await fs.readdir(formDir)).sort();
        await prisma.chainlistRowTask.update({
            where: { id: first.id },
            data: {
                attachments: [photo, missing].map(({ name }) => ({
                    type: 'photo',
                    url: taskUploadUrl(project.id, first.id, 'photo', name),
                })),
            },
        });

        await expect(resolveTaskSubmission(action.id, 'COMPLETED', employee.id)).rejects.toMatchObject({
            code: 'ENOENT',
        });
        expect(await prisma.chainlistRow.findUnique({ where: { row_task_id: linkTask.id } })).toBeNull();
        expect(await prisma.chainlistRowTask.findUnique({ where: { id: action.id } })).toMatchObject({
            completed_at: null,
        });
        await drainFileDeletions();
        expect((await fs.readdir(formDir)).sort()).toEqual(before);
    });

    it('rejects enabling both settings on create, modify, and import', () => {
        const settings = { ...linkSettings, setting_independent_form: true, setting_forward_uploads: true };
        const payload = { ...settings, link_blueprint_id: 'cblueprint00000000000001' };
        for (const { schema } of [iStepCreate, iStepUpdate]) {
            expect(schema.safeParse(payload).error?.issues).toEqual([
                expect.objectContaining({ path: ['setting_forward_uploads'] }),
            ]);
            expect(schema.safeParse({ ...payload, setting_independent_form: false }).success).toBe(true);
        }
        const imported = [
            {
                name: 'Import uploads',
                description: 'A blueprint to test imports',
                form: importForm,
                steps: [{ ...settings, link_index: 1 }],
            },
        ];
        expect(iImport.schema.safeParse(imported).error?.issues).toContainEqual(
            expect.objectContaining({ path: [0, 'steps', 0, 'setting_forward_uploads'] }),
        );
    });

    it.each([true, false])('imports a backup with Forward Uploads set to %s', async (enabled) => {
        const [employee] = await pickEmployees(1);
        const { phone } = await prisma.employee.findUniqueOrThrow({ where: { id: employee!.id } });
        const blueprint = { description: 'A blueprint imported from backup', form: importForm };
        const parentName = `Import Forward Uploads ${randomInt(10 ** 9)}`;
        const payload = [
            {
                ...blueprint,
                name: parentName,
                steps: [{ ...linkSettings, link_index: 1, setting_forward_uploads: enabled }],
            },
            {
                ...blueprint,
                name: `${parentName} target`,
                steps: [
                    {
                        type: 'STEP',
                        name: 'Imported regular step',
                        duration: 30,
                        doer_phones: [phone],
                        setting_form_submit: null,
                        setting_utility_mode: false,
                        setting_skip_action: 'CONTINUE_NEXT',
                        setting_yes_jump_step_position: null,
                        setting_no_jump_step_position: null,
                        setting_skip_jump_step_position: null,
                    },
                ],
            },
        ];
        const imported = await importBlueprintFamily(iImport.schema.parse(payload) as ImportBody);
        for (const item of imported) scope.track({ blueprintId: item.id });
        const [link] = imported.find((item) => item.name === parentName)!.steps;
        expect(link?.setting_forward_uploads).toBe(enabled);
        const setting = await prisma.pipelineBlueprintStepSetting.findUniqueOrThrow({
            where: { step_id_name: { step_id: link!.id, name: 'FORWARD_UPLOADS' } },
        });
        expect(setting.status_bool).toBe(enabled);
    });
});
