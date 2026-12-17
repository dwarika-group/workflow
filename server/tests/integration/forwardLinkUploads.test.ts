import { drainFileDeletions } from '../drainFileDeletions';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import {
    removeFormAttachment,
    removeTaskAttachment,
    resolveTaskSubmission,
} from 'modules/chainlists/chainlists.service';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { addBlueprintStep, importBlueprintFamily } from 'modules/pipelines/blueprints/blueprints.service';
import { iImport, iStepCreate, iStepUpdate } from 'modules/pipelines/blueprints/blueprints.validation';
import type { ImportBody } from 'modules/pipelines/blueprints/blueprints.validation';
import { formAttachmentFiles, resolveChainlistFile } from 'util/storage.util';
import type { ChainlistFolder } from 'util/storage.util';
import {
    createBlueprint,
    createProject,
    createRow,
    createScope,
    pickEmployees,
    replaceAttachments,
    replaceFormRecords,
    rowFormData,
} from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

let scope = createScope();

afterEach(async () => {
    await Promise.all(
        scope.projectIds.map((id) => fs.rm(path.join(CHAINLISTS_DIR, id), { recursive: true, force: true })),
    );
    await scope.cleanup();
    scope = createScope();
});

const linkSettings = { type: 'LINK', name: 'Forward uploads link step', color: null } as const;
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
        hostForm: { projectId: project.id, blueprintId: host.id },
        targetForm: { projectId: project.id, blueprintId: target.id },
        stepFolder: (stepId: string) => ({ projectId: project.id, blueprintId: host.id, stepId }),
    };
};

const fileName = (type: 'photo' | 'document') =>
    `${randomInt(10 ** 13)
        .toString()
        .padStart(13, '0')}${Date.now()}.${type === 'photo' ? 'webp' : 'pdf'}`;

const store = async (folder: ChainlistFolder, type: 'photo' | 'document', contents: string) => {
    const name = fileName(type);
    const { path: file } = resolveChainlistFile(folder, type, name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
    return { type, name, file };
};

const readStored = (folder: ChainlistFolder, type: 'photo' | 'document', name: string) =>
    fs.readFile(resolveChainlistFile(folder, type, name).path, 'utf8');

const missing = (file: string) => expect(fs.access(file)).rejects.toMatchObject({ code: 'ENOENT' });

describe('Forward Uploads on a Link step', () => {
    it.each([
        { forwardUploads: true, asyncMode: false },
        { forwardUploads: true, asyncMode: true },
        { forwardUploads: false, asyncMode: false },
    ])(
        'spawns the child with forwarding=$forwardUploads and async=$asyncMode',
        async ({ forwardUploads, asyncMode }) => {
            const {
                employee,
                target,
                project,
                row,
                first,
                second,
                action,
                linkTask,
                hostForm,
                targetForm,
                stepFolder,
            } = await setup(forwardUploads, asyncMode);
            const photo = await store(stepFolder(first.step_id), 'photo', 'step photo');
            const document = await store(stepFolder(second.step_id), 'document', 'step document');
            const inherited = await store(hostForm, 'photo', 'start form photo');
            const startForm = [
                { type: 'text', label: 'Name', data: 'Start form text' },
                { type: 'photos', label: 'Start form photos', data: [{ type: 'photo', name: inherited.name }] },
            ];
            await prisma.chainlistRow.update({
                where: { id: row.id },
                data: { records: replaceFormRecords(startForm) },
            });
            await prisma.chainlistRowTask.update({
                where: { id: first.id },
                data: {
                    attachments: replaceAttachments([
                        { type: 'photo', name: photo.name },
                        { type: 'location', lat: 1, lng: 2, city: '', area: '' },
                    ]),
                },
            });
            await prisma.chainlistRowTask.update({
                where: { id: second.id },
                data: { attachments: replaceAttachments([{ type: 'document', name: document.name }]) },
            });

            const result = await resolveTaskSubmission(action.id, 'COMPLETED', employee.id);
            const child = await prisma.chainlistRow.findUniqueOrThrow({ where: { row_task_id: linkTask.id } });
            const childForm = await rowFormData(child.id);
            expect(child.blueprint_id).toBe(target.id);
            expect(result.newRows.map(({ row }) => row.form_data)).toEqual([childForm]);
            expect(await readStored(targetForm, 'photo', inherited.name)).toBe('start form photo');
            if (!forwardUploads) {
                expect(childForm).toEqual(startForm);
                return;
            }

            expect(childForm).toEqual([
                ...startForm,
                { type: 'photos', label: 'Forwarded photos', data: [{ type: 'photo', name: photo.name }] },
                { type: 'documents', label: 'Forwarded documents', data: [{ type: 'document', name: document.name }] },
            ]);
            expect(await readStored(targetForm, 'photo', photo.name)).toBe('step photo');
            expect(await readStored(targetForm, 'document', document.name)).toBe('step document');

            await removeTaskAttachment(project.id, first.id, 'photo', photo.name);
            await drainFileDeletions();
            await missing(photo.file);
            expect(await readStored(targetForm, 'photo', photo.name)).toBe('step photo');
            expect(await rowFormData(child.id)).toEqual(childForm);

            await removeRow(row.id);
            expect(await prisma.chainlistRow.findUnique({ where: { id: row.id } })).toBeNull();
            expect(await prisma.chainlistRow.findUnique({ where: { id: child.id } })).toMatchObject({
                row_task_id: null,
            });
            expect(await rowFormData(child.id)).toEqual(childForm);
            await drainFileDeletions();
            await missing(document.file);
            await missing(inherited.file);
            expect(await readStored(targetForm, 'document', document.name)).toBe('step document');
            expect(await readStored(targetForm, 'photo', inherited.name)).toBe('start form photo');

            const [updated] = await removeFormAttachment(project.id, target.id, 'photo', photo.name);
            expect(formAttachmentFiles(updated!.form_data)).toEqual([
                { type: 'photo', name: inherited.name },
                { type: 'document', name: document.name },
            ]);
            await drainFileDeletions();
            await missing(resolveChainlistFile(targetForm, 'photo', photo.name).path);
            expect(await readStored(targetForm, 'photo', inherited.name)).toBe('start form photo');
        },
    );

    it('keeps the parent copy when the linked child row is deleted', async () => {
        const { employee, row, action, linkTask, hostForm, targetForm } = await setup(false, false);
        const inherited = await store(hostForm, 'document', 'parent document');
        await prisma.chainlistRow.update({
            where: { id: row.id },
            data: {
                records: replaceFormRecords([
                    { type: 'documents', label: 'Files', data: [{ type: 'document', name: inherited.name }] },
                ]),
            },
        });

        await resolveTaskSubmission(action.id, 'COMPLETED', employee.id);
        const child = await prisma.chainlistRow.findUniqueOrThrow({ where: { row_task_id: linkTask.id } });
        const childCopy = resolveChainlistFile(targetForm, 'document', inherited.name).path;
        expect(childCopy).not.toBe(inherited.file);
        expect(await fs.readFile(childCopy, 'utf8')).toBe('parent document');

        await removeRow(child.id);
        await drainFileDeletions();

        await missing(childCopy);
        expect(await fs.readFile(inherited.file, 'utf8')).toBe('parent document');
    });

    it('rolls back the link and removes partial copies when a source file is missing', async () => {
        const { employee, first, action, linkTask, targetForm, stepFolder } = await setup(true, false);
        const photo = await store(stepFolder(first.step_id), 'photo', 'step photo');
        const absent = await store(stepFolder(first.step_id), 'photo', 'deleted photo');
        await fs.rm(absent.file);
        const formDir = path.dirname(resolveChainlistFile(targetForm, 'photo', photo.name).path);
        await fs.mkdir(formDir, { recursive: true });
        const before = (await fs.readdir(formDir)).sort();
        await prisma.chainlistRowTask.update({
            where: { id: first.id },
            data: {
                attachments: replaceAttachments([photo, absent].map(({ name }) => ({ type: 'photo' as const, name }))),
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
                        setting_form_submit: false,
                        form_links: [],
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
