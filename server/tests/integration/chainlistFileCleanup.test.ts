import type { TaskAttachment } from 'modules/chainlists/timeline/timeline.types';
import { drainFileDeletions } from '../drainFileDeletions';
import { describe, it, expect, afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import Module from 'node:module';
import sharp from 'sharp';
import { prisma } from 'config/database.config';
import {
    addTaskAttachments,
    createRowForForm,
    requireAuthenticatedFormEntry,
    removeStepAttachment,
    resolveTaskSubmission,
    uploadPublicFormFiles,
} from 'modules/chainlists/chainlists.service';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { updateForm } from 'modules/pipelines/blueprints/blueprints.service';
import { deleteProject } from 'modules/pipelines/projects/projects.service';
import { formAttachmentFiles, taskAttachmentFiles, uploadChainlistFiles } from 'util/storage.util';
import { DELETION_JOBS, UPLOAD_HOLD_MS } from 'util/fileDeletionQueue.util';
import { redis } from 'config/cache.config';
import {
    createBlueprint,
    createProject,
    createScope,
    pickEmployees,
    taskAttachmentsOf,
    rowFormData,
} from '../fixtures';

const bucket = vi.hoisted(() => {
    const keys = new Set<string>();
    const refuse = new Set<string>();
    return {
        keys,
        refuse,
        put: (key: string) => {
            keys.add(key);
            return Promise.resolve({});
        },
        copy: (_from: string, to: string) => {
            keys.add(to);
            return Promise.resolve({});
        },
        del: (target: string | { prefix: string }) => {
            const matches =
                typeof target === 'string' ? [target] : [...keys].filter((key) => key.startsWith(target.prefix));
            if (matches.some((key) => refuse.has(key))) return Promise.reject(new Error('storage refused'));
            matches.forEach((key) => keys.delete(key));
            return Promise.resolve();
        },
    };
});

vi.mock('config/storage.config', () => ({ blob: bucket }));

const FORM = [
    { label: 'Name', type: 'text', min: 1, max: 50, required: true, row: 1 },
    { label: 'Photos', type: 'photos', required: false, min: 1, max: 6 },
    { label: 'Documents', type: 'documents', required: false, min: 1, max: 6 },
];

const asUpload = (buffer: Buffer) => ({ buffer }) as Express.Multer.File;
const photo = async () =>
    asUpload(
        await sharp({ create: { width: 4, height: 4, channels: 3, background: '#888888' } })
            .png()
            .toBuffer(),
    );
const pdf = () => asUpload(Buffer.from('%PDF-1.4\n%%EOF\n'));

type ModuleLoader = (request: string, ...rest: unknown[]) => unknown;
const moduleInternals = Module as unknown as { _load: ModuleLoader };
const originalLoad = moduleInternals._load;

beforeAll(() => {
    moduleInternals._load = function (this: unknown, request: string, ...rest: unknown[]) {
        if (request === 'modules/pipelines/projects/projects.service') {
            return { invalidateProject: async () => undefined, broadcastProjectUpdate: async () => undefined };
        }
        return originalLoad.call(this, request, ...rest);
    };
});

afterAll(() => {
    moduleInternals._load = originalLoad;
});

let scope = createScope();
beforeEach(() => {
    bucket.keys.clear();
    bucket.refuse.clear();
});
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const allowStepFiles = (stepId: string) =>
    prisma.pipelineBlueprintStepSetting.upsert({
        where: { step_id_name: { step_id: stepId, name: 'FILE_UPLOAD' } },
        create: { step_id: stepId, name: 'FILE_UPLOAD', status_enum: 'OPTIONAL', status_bool: false },
        update: { status_enum: 'OPTIONAL' },
    });

const setUpProject = async (label: string) => {
    const [employee] = await pickEmployees(1);
    const blueprint = await createBlueprint(scope, label, [{}, {}], employee!.id);
    await allowStepFiles(blueprint.steps[0]!.id);
    await updateForm(blueprint.id, { form: FORM } as never);
    const project = await createProject(scope, blueprint.id, label);
    await upsertProjectFormSetting(project.id, blueprint.id, {
        setting_internal_form_enabled: true,
        setting_external_form_enabled: true,
    });
    return { employee: employee!, blueprint, project };
};

const addEntryWithFiles = async ({ employee, blueprint, project }: Awaited<ReturnType<typeof setUpProject>>) => {
    const photos = await uploadPublicFormFiles(project.id, blueprint.id, [await photo(), await photo()], 'photo');
    const documents = await uploadPublicFormFiles(project.id, blueprint.id, [pdf()], 'document');
    expect(photos.files).toEqual([
        { type: 'photo', name: expect.stringMatching(/^\d{26}\.webp$/) },
        { type: 'photo', name: expect.stringMatching(/^\d{26}\.webp$/) },
    ]);
    expect(documents.files).toEqual([{ type: 'document', name: expect.stringMatching(/^\d{26}\.pdf$/) }]);
    const form = await requireAuthenticatedFormEntry(project.id, blueprint.id, null);
    const { row } = await createRowForForm(form, [
        { label: 'Name', data: 'Entry with files' },
        { label: 'Photos', data: photos.files },
        { label: 'Documents', data: documents.files },
    ]);
    expect(row.form_data).toEqual([
        { type: 'text', label: 'Name', data: 'Entry with files' },
        { type: 'photos', label: 'Photos', data: photos.files },
        { type: 'documents', label: 'Documents', data: documents.files },
    ]);
    const taskId = row.points[0]!.id;
    await addTaskAttachments(taskId, [await photo()], 'photo', employee.id);
    const { task } = await addTaskAttachments(taskId, [pdf()], 'document', employee.id);
    expect(task.attachments).toEqual([
        { type: 'photo', name: expect.stringMatching(/^\d{26}\.webp$/) },
        { type: 'document', name: expect.stringMatching(/^\d{26}\.pdf$/) },
    ]);
    const folder = (file: { type: string; name: string }) => `${file.type}s/${file.name}`;
    expect([...bucket.keys]).toEqual(
        expect.arrayContaining([
            ...[...photos.files, ...documents.files].map(
                (file) => `chainlists/${project.id}/${blueprint.id}/${folder(file)}`,
            ),
            ...(task.attachments as TaskAttachment[]).flatMap((file) =>
                file.type === 'location'
                    ? []
                    : [`chainlists/${project.id}/${blueprint.id}/${task.step_id}/${folder(file)}`],
            ),
        ]),
    );
    return row;
};

describe('deleting removes uploaded files from storage', () => {
    it('removes the form and step files of every entry when a project is deleted', async () => {
        const context = await setUpProject('file-cleanup-project');
        await addEntryWithFiles(context);
        await addEntryWithFiles(context);
        expect(bucket.keys.size).toBe(10);

        await deleteProject(context.project.id);
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([]);
    });

    it('removes the form and step files of an entry when it is deleted', async () => {
        const context = await setUpProject('file-cleanup-row');
        const kept = await addEntryWithFiles(context);
        const removed = await addEntryWithFiles(context);
        expect(bucket.keys.size).toBe(10);

        await removeRow(removed.id);
        await drainFileDeletions();

        expect(bucket.keys.size).toBe(5);
        await removeRow(kept.id);
        await drainFileDeletions();
        expect([...bucket.keys]).toEqual([]);
    });

    it('removes files on linked entries and duplicated entries with the project', async () => {
        const [employee] = await pickEmployees(1);
        const child = await createBlueprint(scope, 'file-link-child', [{}, {}], employee!.id);
        const parent = await createBlueprint(
            scope,
            'file-link-parent',
            [{ no: 'RESTART_DUPLICATE' }, { type: 'LINK', linkBlueprintId: child.id }, {}],
            employee!.id,
        );
        await Promise.all([allowStepFiles(parent.steps[0]!.id), allowStepFiles(child.steps[0]!.id)]);
        await updateForm(parent.id, { form: FORM } as never);
        const project = await createProject(scope, parent.id, 'file-link');
        await upsertProjectFormSetting(project.id, parent.id, {
            setting_internal_form_enabled: true,
            setting_external_form_enabled: true,
        });
        const context = { employee: employee!, blueprint: parent, project };

        const linked = await addEntryWithFiles(context);
        await resolveTaskSubmission(linked.points[0]!.id, 'COMPLETED', employee!.id);
        const childRow = await prisma.chainlistRow.findFirstOrThrow({
            where: { project_id: project.id, blueprint_id: child.id },
            select: { tasks: { select: { id: true }, orderBy: { step: { position: 'asc' } } } },
        });
        await addTaskAttachments(childRow.tasks[0]!.id, [await photo()], 'photo', employee!.id);

        const linkedFiles = formAttachmentFiles(linked.form_data);
        for (const file of linkedFiles) {
            expect(bucket.keys).toContain(`chainlists/${project.id}/${child.id}/${file.type}s/${file.name}`);
        }

        const duplicated = await addEntryWithFiles(context);
        await resolveTaskSubmission(duplicated.points[0]!.id, 'CANCELLED', employee!.id);
        const copies = await prisma.chainlistRow.findMany({
            where: { project_id: project.id, blueprint_id: parent.id, id: { notIn: [linked.id, duplicated.id] } },
            select: { id: true },
        });
        expect(copies).toHaveLength(1);
        const duplicatedNames = formAttachmentFiles(duplicated.form_data).map(({ name }) => name);
        for (const file of formAttachmentFiles(await rowFormData(copies[0]!.id))) {
            expect(duplicatedNames).not.toContain(file.name);
            expect(bucket.keys).toContain(`chainlists/${project.id}/${parent.id}/${file.type}s/${file.name}`);
        }
        expect(bucket.keys.size).toBe(17);

        await deleteProject(project.id);
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([]);
    });

    it('keeps deleting the other files when one stored entry is not a file address', async () => {
        const context = await setUpProject('file-bad-entry');
        const row = await addEntryWithFiles(context);
        await prisma.chainlistFormRecord.create({
            data: { row_id: row.id, name: 'Photos', data: 'not-a-file', type: 'PHOTO' },
        });

        await expect(removeRow(row.id)).resolves.toBeDefined();
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([]);
    });

    it('still finishes the delete when storage refuses one file', async () => {
        const context = await setUpProject('file-storage-error');
        const row = await addEntryWithFiles(context);
        const refused = [...bucket.keys][0]!;
        bucket.refuse.add(refused);

        await expect(removeRow(row.id)).resolves.toBeDefined();
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([refused]);
        expect(await prisma.chainlistRow.count({ where: { id: row.id } })).toBe(0);
        bucket.refuse.delete(refused);
        const clock = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_001);
        try {
            await drainFileDeletions();
        } finally {
            clock.mockRestore();
        }
        expect([...bucket.keys]).toEqual([]);
    });
});

describe('removing a step file by its step and name', () => {
    it('finds the task that holds the file and ignores unknown names', async () => {
        const context = await setUpProject('file-cleanup-step-remove');
        const row = await addEntryWithFiles(context);
        const other = await addEntryWithFiles(context);
        const { project, blueprint } = context;
        const task = await prisma.chainlistRowTask.findUniqueOrThrow({
            where: { id: row.points[0]!.id },
            select: { step_id: true, attachments: true },
        });
        const [photo] = taskAttachmentFiles(task.attachments);
        const location = { projectId: project.id, blueprintId: blueprint.id, stepId: task.step_id };

        expect(await removeStepAttachment(location, 'photo', '99999999999999999999999999.webp')).toBeNull();
        const removed = await removeStepAttachment(location, 'photo', photo!.name);
        expect(removed?.changed).toBe(true);
        expect(removed?.task.attachments).not.toContainEqual(photo);
        expect(await removeStepAttachment(location, 'photo', photo!.name)).toBeNull();

        expect(await taskAttachmentsOf(other.points[0]!.id)).toHaveLength(2);
        await drainFileDeletions();
        expect(bucket.keys.has(`chainlists/${project.id}/${blueprint.id}/${task.step_id}/photos/${photo!.name}`)).toBe(
            false,
        );
    });
});

describe('uploads wait an hour to be claimed', () => {
    const later = <T>(ms: number, run: () => Promise<T>): Promise<T> => {
        const now = Date.now() + ms;
        const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
        return run().finally(() => clock.mockRestore());
    };
    const uploadPhotos = async (label: string) => {
        const context = await setUpProject(label);
        const { files } = await uploadPublicFormFiles(
            context.project.id,
            context.blueprint.id,
            [await photo()],
            'photo',
        );
        const key = `chainlists/${context.project.id}/${context.blueprint.id}/photos/${files[0]!.name}`;
        const form = await requireAuthenticatedFormEntry(context.project.id, context.blueprint.id, null);
        const submit = () =>
            createRowForForm(form, [
                { label: 'Name', data: label },
                { label: 'Photos', data: files },
            ]);
        return { ...context, files, key, submit };
    };

    it('deletes an upload that is never submitted after an hour', async () => {
        const { key } = await uploadPhotos('upload-abandoned');
        await later(UPLOAD_HOLD_MS - 1_000, drainFileDeletions);
        expect(bucket.keys.has(key)).toBe(true);

        await later(UPLOAD_HOLD_MS + 1_000, drainFileDeletions);
        expect(bucket.keys.has(key)).toBe(false);
    });

    it('keeps an upload once its entry is submitted', async () => {
        const { key, submit } = await uploadPhotos('upload-submitted');
        await submit();

        await later(UPLOAD_HOLD_MS + 1_000, drainFileDeletions);
        expect(bucket.keys.has(key)).toBe(true);
    });

    it('refuses an entry whose upload expired or was never uploaded', async () => {
        const { key, submit, project, blueprint } = await uploadPhotos('upload-expired');
        await expect(later(UPLOAD_HOLD_MS + 1_000, submit)).rejects.toMatchObject({
            message: 'Uploaded file has expired.',
            code: 409,
        });
        await later(UPLOAD_HOLD_MS + 1_000, drainFileDeletions);
        expect(bucket.keys.has(key)).toBe(false);

        const form = await requireAuthenticatedFormEntry(project.id, blueprint.id, null);
        await expect(
            createRowForForm(form, [
                { label: 'Name', data: 'never uploaded' },
                { label: 'Photos', data: [{ type: 'photo', name: `${'5'.repeat(26)}.webp` }] },
            ]),
        ).rejects.toMatchObject({ message: 'Uploaded file has expired.', code: 409 });
        expect(await prisma.chainlistRow.count({ where: { project_id: project.id } })).toBe(0);
    });

    it('keeps an attached step upload and deletes one never attached after an hour', async () => {
        const context = await setUpProject('upload-step-claim');
        const row = await addEntryWithFiles(context);
        const task = await prisma.chainlistRowTask.findUniqueOrThrow({
            where: { id: row.points[0]!.id },
            select: { step_id: true, attachments: true },
        });
        const [attached] = taskAttachmentFiles(task.attachments);
        const folder = { projectId: context.project.id, blueprintId: context.blueprint.id, stepId: task.step_id };
        const [unattached] = await uploadChainlistFiles([await photo()], folder, 'photo');
        const key = (name: string) =>
            `chainlists/${context.project.id}/${context.blueprint.id}/${task.step_id}/photos/${name}`;
        expect(await redis.hget(DELETION_JOBS, key(attached!.name))).toBeNull();

        await later(UPLOAD_HOLD_MS + 1_000, drainFileDeletions);
        expect(bucket.keys.has(key(attached!.name))).toBe(true);
        expect(bucket.keys.has(key(unattached!.name))).toBe(false);
    });
});
