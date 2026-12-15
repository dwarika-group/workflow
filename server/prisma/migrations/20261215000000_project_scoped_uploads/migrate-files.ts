import { constants } from 'node:fs';
import { copyFile, mkdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import dotenv from 'dotenv';
import { BlobError } from '@upstash/blob';
import { Client } from 'pg';

const SERVER_DIR = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(SERVER_DIR, '.env') });

const { blob } = require('../../../src/config/storage.config') as typeof import('../../../src/config/storage.config');
const { DATABASE_URL } = require('../../prisma.config') as { DATABASE_URL: string };

interface FileReference {
    project_id: string;
    category: 'forms' | 'steps';
    folder: 'photos' | 'documents';
    filename: string;
}

const findReferences = async (db: Client): Promise<FileReference[]> => {
    const { rows } = await db.query<FileReference>(String.raw`
        WITH form_data AS (
            SELECT project_id, form_data FROM "ChainlistRow"
            UNION ALL
            SELECT t.project_id, l.form_data FROM "ChainlistRowTaskLink" l
            JOIN "ChainlistRowTask" t ON t.id = l.row_task_id
        ), uploads AS (
            SELECT project_id, 'forms' AS category, field->>'type' AS folder, value #>> '{}' AS reference
            FROM form_data
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(form_data) = 'array' THEN form_data ELSE '[]'::jsonb END
            ) AS fields(field)
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(field->'data') = 'array' THEN field->'data' ELSE '[]'::jsonb END
            ) AS files(value)
            WHERE field->>'type' IN ('photos', 'documents') AND jsonb_typeof(value) = 'string'
            UNION ALL
            SELECT project_id, 'steps',
                CASE attachment->>'type' WHEN 'photo' THEN 'photos' ELSE 'documents' END,
                attachment->>'url'
            FROM "ChainlistRowTask"
            CROSS JOIN LATERAL jsonb_array_elements(
                CASE WHEN jsonb_typeof(attachments) = 'array' THEN attachments ELSE '[]'::jsonb END
            ) AS entries(attachment)
            WHERE attachment->>'type' IN ('photo', 'document') AND jsonb_typeof(attachment->'url') = 'string'
        ), files AS (
            SELECT project_id, category, folder, CASE folder
                WHEN 'photos' THEN substring(reference FROM '(?:^|/)([0-9]{26}\.webp)(?:/show)?(?:[?#].*)?$')
                WHEN 'documents' THEN substring(reference FROM '(?:^|/)([0-9]{26}\.pdf)(?:/show)?(?:[?#].*)?$')
            END AS filename
            FROM uploads
        )
        SELECT DISTINCT project_id, category, folder, filename FROM files WHERE filename IS NOT NULL
    `);
    return rows;
};

const localPath = (key: string) => path.join(SERVER_DIR, 'uploads', key);
const isMissing = (error: unknown) =>
    (error instanceof BlobError && error.code === 'not_found') || (error as NodeJS.ErrnoException).code === 'ENOENT';

async function fileSize(key: string): Promise<number | null> {
    try {
        return blob ? (await blob.info(key)).size : (await stat(localPath(key))).size;
    } catch (error) {
        if (isMissing(error)) return null;
        throw error;
    }
}

async function ensureCopied(source: string, destination: string): Promise<boolean> {
    const [sourceSize, destinationSize] = await Promise.all([fileSize(source), fileSize(destination)]);
    if (sourceSize === null) {
        if (destinationSize === null) throw new Error(`Missing attachment at ${source} and ${destination}`);
        return false;
    }
    if (destinationSize !== null && destinationSize !== sourceSize) {
        throw new Error(`Size mismatch between ${source} and ${destination}`);
    }
    if (destinationSize === null) {
        if (blob) {
            const copied = await blob.copy(source, destination);
            if (copied.size !== sourceSize) throw new Error(`Size mismatch after copying ${source}`);
        } else {
            await mkdir(path.dirname(localPath(destination)), { recursive: true });
            await copyFile(localPath(source), localPath(destination), constants.COPYFILE_EXCL);
        }
    }
    return true;
}

async function migrate() {
    const deleteLegacy = process.argv[2] === '--delete-legacy';
    if (process.argv.length !== (deleteLegacy ? 3 : 2)) throw new Error('Expected no arguments or --delete-legacy');

    const db = new Client({ connectionString: DATABASE_URL });
    await db.connect();
    try {
        const references = await findReferences(db);
        const legacyKeys = new Set<string>();
        for (const { project_id, category, folder, filename } of references) {
            if (!/^[a-z0-9_-]+$/i.test(project_id)) throw new Error(`Invalid project ID ${project_id}`);
            const source = `chainlists/${category === 'forms' ? 'forms' : 'tasks'}/${folder}/${filename}`;
            const destination = `chainlists/${project_id}/${category}/${folder}/${filename}`;
            if (await ensureCopied(source, destination)) legacyKeys.add(source);
        }
        if (deleteLegacy) {
            for (const key of legacyKeys) {
                try {
                    if (blob) await blob.del(key);
                    else await unlink(localPath(key));
                } catch (error) {
                    if (!isMissing(error)) throw error;
                }
            }
        }
        console.log(`Verified ${references.length} project attachment paths.`);
        if (deleteLegacy) console.log(`Removed ${legacyKeys.size} legacy files.`);
    } finally {
        await db.end();
    }
}

migrate().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
});
