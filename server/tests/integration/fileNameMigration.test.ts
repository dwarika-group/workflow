import fs from 'fs';
import path from 'path';
import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { BlobError, type Bucket } from '@upstash/blob';
import { Client } from 'pg';
import { prisma } from 'config/database.config';
import { blobStore, moveChainlistFiles, referencesSql, type FileReference } from '../../src/scripts/moveChainlistFiles';
import {
    createBlueprint,
    createEmployee,
    createProject,
    createRow,
    createScope,
    linkFormData,
    rowFormData,
} from '../fixtures';

const MIGRATION = path.join(__dirname, '../../prisma/migrations/20261216000000_file_name_references/migration.sql');
const TABLE_MIGRATION = path.join(
    __dirname,
    '../../prisma/migrations/20261217000000_task_attachment_records/migration.sql',
);
const FORM_MIGRATION = path.join(__dirname, '../../prisma/migrations/20261217010000_form_records/migration.sql');
const statement = (file: string, start: string) => {
    const sql = fs.readFileSync(file, 'utf8');
    const from = sql.indexOf(start);
    return sql.slice(from, sql.indexOf(';\n', from) + 1);
};

const names = {
    formPhoto: '10000000000000000000000001.webp',
    singularPhoto: '10000000000000000000000002.webp',
    wipPhoto: '10000000000000000000000003.webp',
    formDocument: '10000000000000000000000004.pdf',
    stepPhoto: '10000000000000000000000005.webp',
    stepDocument: '10000000000000000000000006.pdf',
    wipStepPhoto: '10000000000000000000000007.webp',
    linkPhoto: '10000000000000000000000008.webp',
};

const runSql = async (sql: string) => {
    const client = new Client({
        host: process.env.DB_DIRECT_HOST || process.env.DB_HOST,
        port: Number(process.env.DB_DIRECT_PORT || process.env.DB_PORT),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
    });
    await client.connect();
    try {
        await client.query(sql);
    } finally {
        await client.end();
    }
};

const runMigration = () => runSql(fs.readFileSync(MIGRATION, 'utf8'));
const runTableMigrations = async () => {
    await runSql(statement(TABLE_MIGRATION, 'INSERT INTO "ChainlistRowTaskAttachment"'));
    await runSql(statement(FORM_MIGRATION, 'WITH owners AS'));
};

const JSON_COLUMNS = [
    ['ChainlistRowTask', 'attachments'],
    ['ChainlistRow', 'form_data'],
    ['ChainlistRowTaskLink', 'form_data'],
];
beforeAll(async () => {
    for (const [table, column] of JSON_COLUMNS) {
        await runSql(`ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "${column}" jsonb`);
    }
});
afterAll(async () => {
    for (const [table, column] of JSON_COLUMNS)
        await runSql(`ALTER TABLE "${table}" DROP COLUMN IF EXISTS "${column}"`);
});

const setJson = (table: string, column: string, value: unknown, where: string, id: string) =>
    prisma.$executeRawUnsafe(
        `UPDATE "${table}" SET "${column}" = $1::jsonb WHERE "${where}" = $2`,
        JSON.stringify(value),
        id,
    );

const readJson = async (table: string, column: string, where: string, id: string) =>
    (
        await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
            `SELECT "${column}" AS value FROM "${table}" WHERE "${where}" = $1`,
            id,
        )
    )[0]!.value;

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

const setUp = async () => {
    const doer = await createEmployee(scope, 'file-names-doer');
    const child = await createBlueprint(scope, 'file-names-child', [{}], doer.id);
    const parent = await createBlueprint(
        scope,
        'file-names',
        [{}, { type: 'LINK', linkBlueprintId: child.id }],
        doer.id,
    );
    const project = await createProject(scope, parent.id, 'file-names');
    const row = await createRow(
        project.id,
        parent.id,
        parent.steps.map((s) => s.id),
        () => ({}),
    );
    const [stepTask, linkTask] = row.tasks as [(typeof row.tasks)[0], (typeof row.tasks)[0]];
    const p = project.id;
    const b = parent.id;
    const t = stepTask.id;

    await setJson(
        'ChainlistRow',
        'form_data',
        [
            { label: 'Name', type: 'text', data: 'photos/10000000000000000000000099.webp' },
            {
                label: 'Photos',
                type: 'photos',
                data: [
                    `/api/v1/chainlists/projects/${p}/blueprints/${b}/form/uploads/photo/${names.formPhoto}/show`,
                    `/api/v1/chainlists/project/${p}/blueprint/${b}/form/upload/photo/${names.singularPhoto}/show`,
                    `photos/${names.wipPhoto}`,
                    'blob:http://localhost/unknown',
                ],
            },
            {
                label: 'Documents',
                type: 'documents',
                data: [
                    `/api/v1/chainlists/projects/${p}/blueprints/${b}/form/uploads/document/${names.formDocument}/show`,
                ],
            },
            { label: 'Site', type: 'location', data: ['22.570000, 88.360000', 'Kolkata', 'Salt Lake, Sector V'] },
        ],
        'id',
        row.id,
    );
    await prisma.$executeRawUnsafe(
        'UPDATE "ChainlistRowTask" SET "attachments" = $1::jsonb WHERE id = $2',
        JSON.stringify([
            {
                url: `/api/v1/chainlists/project/${p}/task/${t}/upload/photo/${names.stepPhoto}/show`,
                type: 'photo',
            },
            {
                url: `/api/v1/chainlists/projects/${p}/tasks/${t}/uploads/document/${names.stepDocument}/show`,
                type: 'document',
            },
            { url: `photos/${names.wipStepPhoto}`, type: 'photo' },
            { type: 'location', lat: 1.5, lng: 2.5 },
        ]),
        t,
    );
    await prisma.chainlistRowTaskLink.create({ data: { row_task_id: linkTask.id } });
    await setJson(
        'ChainlistRowTaskLink',
        'form_data',
        [
            {
                label: 'Photos',
                type: 'photos',
                data: [
                    `/api/v1/chainlists/projects/${p}/blueprints/${child.id}/form/uploads/photo/${names.linkPhoto}/show`,
                ],
            },
        ],
        'row_task_id',
        linkTask.id,
    );

    return { project, parent, child, row, stepTask, linkTask };
};

const readBack = async (context: Awaited<ReturnType<typeof setUp>>) => ({
    row: { form_data: await readJson('ChainlistRow', 'form_data', 'id', context.row.id) },
    task: (
        await prisma.$queryRawUnsafe<{ attachments: unknown }[]>(
            'SELECT "attachments" FROM "ChainlistRowTask" WHERE id = $1',
            context.stepTask.id,
        )
    )[0]!,
    link: { form_data: await readJson('ChainlistRowTaskLink', 'form_data', 'row_task_id', context.linkTask.id) },
});

const photo = (name: string) => ({ type: 'photo', name });
const document = (name: string) => ({ type: 'document', name });

describe('file name references migration', () => {
    it('converts every stored file reference and changes nothing when run again', async () => {
        const context = await setUp();

        await runMigration();
        const converted = await readBack(context);

        expect(converted.row.form_data).toEqual([
            { label: 'Name', type: 'text', data: 'photos/10000000000000000000000099.webp' },
            {
                label: 'Photos',
                type: 'photos',
                data: [
                    photo(names.formPhoto),
                    photo(names.singularPhoto),
                    photo(names.wipPhoto),
                    'blob:http://localhost/unknown',
                ],
            },
            { label: 'Documents', type: 'documents', data: [document(names.formDocument)] },
            { label: 'Site', type: 'location', data: ['22.570000, 88.360000', 'Kolkata', 'Salt Lake, Sector V'] },
        ]);
        expect(converted.task.attachments).toEqual([
            photo(names.stepPhoto),
            document(names.stepDocument),
            photo(names.wipStepPhoto),
            { type: 'location', lat: 1.5, lng: 2.5 },
        ]);
        expect(converted.link.form_data).toEqual([{ label: 'Photos', type: 'photos', data: [photo(names.linkPhoto)] }]);
        await runMigration();
        expect(await readBack(context)).toEqual(converted);

        await runTableMigrations();
        const records = await prisma.chainlistRowTaskAttachment.findMany({
            where: { task_id: context.stepTask.id },
            orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
            select: { data: true, type: true },
        });
        expect(records).toEqual([
            { type: 'PHOTO', data: names.stepPhoto },
            { type: 'DOCUMENT', data: names.stepDocument },
            { type: 'PHOTO', data: names.wipStepPhoto },
            { type: 'LOCATION', data: '["1.500000, 2.500000","",""]' },
        ]);
        expect(await rowFormData(context.row.id)).toEqual([
            { label: 'Name', type: 'text', data: 'photos/10000000000000000000000099.webp' },
            {
                label: 'Photos',
                type: 'photos',
                data: [photo(names.formPhoto), photo(names.singularPhoto), photo(names.wipPhoto)],
            },
            { label: 'Documents', type: 'documents', data: [document(names.formDocument)] },
            { label: 'Site', type: 'location', data: ['22.570000, 88.360000', 'Kolkata', 'Salt Lake, Sector V'] },
        ]);
        expect(await linkFormData(context.linkTask.id)).toEqual([
            { label: 'Photos', type: 'photos', data: [photo(names.linkPhoto)] },
        ]);
    });

    it('copies files to the same folders before and after the conversion', async () => {
        const context = await setUp();
        const p = context.project.id;
        const b = context.parent.id;
        const s = context.stepTask.step_id;
        const linkStep = context.linkTask.step_id;
        const legacy: Record<string, number> = {
            [`chainlists/forms/photos/${names.formPhoto}`]: 1,
            [`chainlists/form/photos/${names.singularPhoto}`]: 2,
            [`chainlists/${p}/forms/photos/${names.wipPhoto}`]: 3,
            [`chainlists/forms/documents/${names.formDocument}`]: 4,
            [`chainlists/tasks/photos/${names.stepPhoto}`]: 5,
            [`chainlists/tasks/documents/${names.stepDocument}`]: 6,
            [`chainlists/${p}/steps/photos/${names.wipStepPhoto}`]: 7,
            [`chainlists/forms/photos/${names.linkPhoto}`]: 8,
        };
        const expected = {
            [`chainlists/${p}/${b}/photos/${names.formPhoto}`]: 1,
            [`chainlists/${p}/${b}/photos/${names.singularPhoto}`]: 2,
            [`chainlists/${p}/${b}/photos/${names.wipPhoto}`]: 3,
            [`chainlists/${p}/${b}/documents/${names.formDocument}`]: 4,
            [`chainlists/${p}/${b}/${s}/photos/${names.stepPhoto}`]: 5,
            [`chainlists/${p}/${b}/${s}/documents/${names.stepDocument}`]: 6,
            [`chainlists/${p}/${b}/${s}/photos/${names.wipStepPhoto}`]: 7,
            [`chainlists/${p}/${b}/${linkStep}/photos/${names.linkPhoto}`]: 8,
        };

        const keys = new Map(Object.entries(legacy));
        const bucket = {
            info: async (key: string) => {
                const size = keys.get(key);
                if (size === undefined) throw new BlobError('not_found');
                return { path: key, size };
            },
            copy: async (from: string, to: string) => {
                keys.set(to, keys.get(from)!);
                return { path: to, size: keys.get(from)! };
            },
            del: async (key: string) => {
                keys.delete(key);
            },
        };
        const store = blobStore(bucket as unknown as Bucket);
        const query = async (sql: string) =>
            (await prisma.$queryRawUnsafe<FileReference[]>(sql)).filter(
                (r) => !('project_id' in r) || r.project_id === p,
            );
        const log = { info: () => undefined, warn: () => undefined };

        const before = await moveChainlistFiles(query, store, {}, log);
        expect(before).toMatchObject({ destinations: 8, copied: 8, missing: 0, failed: 0 });
        expect(Object.fromEntries(keys)).toEqual({ ...legacy, ...expected });

        await runMigration();
        const after = await moveChainlistFiles(query, store, { deleteLegacy: true }, log);
        expect(after).toMatchObject({ destinations: 8, copied: 0, present: 8, deleted: 8, failed: 0 });
        expect(Object.fromEntries(keys)).toEqual(expected);

        await runTableMigrations();
        const sort = (refs: FileReference[]) =>
            refs
                .filter((r) => /^\d{26}\./.test(r.reference ?? ''))
                .map((r) => JSON.stringify(r))
                .sort();
        expect(sort(await query(referencesSql({ forms: false, attachments: false })))).toEqual(
            sort(await query(referencesSql({ forms: true, attachments: true }))),
        );
    });
});
