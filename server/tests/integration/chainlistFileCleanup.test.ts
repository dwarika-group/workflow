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
    resolveTaskSubmission,
    uploadPublicFormFiles,
} from 'modules/chainlists/chainlists.service';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { upsertProjectFormSetting } from 'modules/pipelines/projects/formSettings.model';
import { updateForm } from 'modules/pipelines/blueprints/blueprints.service';
import { deleteProject } from 'modules/pipelines/projects/projects.service';
import { createBlueprint, createProject, createScope, pickEmployees } from '../fixtures';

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
        del: (key: string) => {
            if (refuse.has(key)) return Promise.reject(new Error('storage refused'));
            keys.delete(key);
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
    const photos = await uploadPublicFormFiles(project.id, [await photo(), await photo()], 'photo');
    const documents = await uploadPublicFormFiles(project.id, [pdf()], 'document');
    expect(photos.urls).toEqual([
        expect.stringMatching(/^photos\/\d{26}\.webp$/),
        expect.stringMatching(/^photos\/\d{26}\.webp$/),
    ]);
    expect(documents.urls).toEqual([expect.stringMatching(/^documents\/\d{26}\.pdf$/)]);
    const form = await requireAuthenticatedFormEntry(project.id, blueprint.id, null);
    const { row } = await createRowForForm(form, [
        { label: 'Name', data: 'Entry with files' },
        { label: 'Photos', data: photos.urls },
        { label: 'Documents', data: documents.urls },
    ]);
    const taskId = row.points[0]!.id;
    await addTaskAttachments(taskId, [await photo()], 'photo', employee.id);
    const { task } = await addTaskAttachments(taskId, [pdf()], 'document', employee.id);
    expect(task.attachments).toEqual([
        { type: 'photo', url: expect.stringMatching(/^photos\/\d{26}\.webp$/) },
        { type: 'document', url: expect.stringMatching(/^documents\/\d{26}\.pdf$/) },
    ]);
    expect([...bucket.keys]).toEqual(
        expect.arrayContaining([
            ...[...photos.urls, ...documents.urls].map((ref) => `chainlists/${project.id}/forms/${ref}`),
            ...(task.attachments as TaskAttachment[]).flatMap((file) =>
                file.type === 'location' ? [] : [`chainlists/${project.id}/steps/${file.url}`],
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

        const duplicated = await addEntryWithFiles(context);
        await resolveTaskSubmission(duplicated.points[0]!.id, 'CANCELLED', employee!.id);
        expect(bucket.keys.size).toBeGreaterThan(11);

        await deleteProject(project.id);
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([]);
    });

    it('keeps deleting the other files when one stored entry is not a file address', async () => {
        const context = await setUpProject('file-bad-entry');
        const row = await addEntryWithFiles(context);
        const stored = await prisma.chainlistRow.findUniqueOrThrow({
            where: { id: row.id },
            select: { form_data: true },
        });
        const formData = stored.form_data as { type: string; label: string; data: string | string[] }[];
        await prisma.chainlistRow.update({
            where: { id: row.id },
            data: {
                form_data: formData.map((f) =>
                    f.type === 'photos' ? { ...f, data: ['not-a-file', ...(f.data as string[])] } : f,
                ),
            },
        });

        await expect(deleteProject(context.project.id)).resolves.toBeDefined();
        await drainFileDeletions();

        expect([...bucket.keys]).toEqual([]);
    });

    it('still finishes the delete when storage refuses one file', async () => {
        const context = await setUpProject('file-storage-error');
        const row = await addEntryWithFiles(context);
        const refused = [...bucket.keys][0]!;
        bucket.refuse.add(refused);

        await expect(deleteProject(context.project.id)).resolves.toBeDefined();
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
