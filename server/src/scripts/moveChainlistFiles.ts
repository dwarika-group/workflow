import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { BlobError, type Bucket } from '@upstash/blob';
import { Client } from 'pg';

export type ReferenceKind = 'form' | 'step' | 'link';
export type FileFolder = 'photos' | 'documents';

export interface FileReference {
    kind: ReferenceKind;
    project_id: string;
    blueprint_id: string;
    step_id: string | null;
    folder: FileFolder;
    reference: string | null;
}

export interface FileStore {
    size: (key: string) => Promise<number | null>;
    copy: (from: string, to: string) => Promise<void>;
    remove: (key: string) => Promise<void>;
}

export interface MoveLogger {
    info: (message: string) => void;
    warn: (message: string) => void;
}

export interface MoveOptions {
    dryRun?: boolean;
    deleteLegacy?: boolean;
}

export interface MoveSummary {
    references: number;
    destinations: number;
    copied: number;
    present: number;
    missing: number;
    failed: number;
    skipped: number;
    deleted: number;
}

export type ReferenceQuery = (sql: string) => Promise<FileReference[]>;

const JSON_FORM_REFERENCES_SQL = `
    WITH form_data AS (
        SELECT 'form' AS kind, r.project_id, r.blueprint_id, NULL::text AS step_id, r.form_data
        FROM "ChainlistRow" r
        UNION ALL
        SELECT 'link', t.project_id, t.blueprint_id, t.step_id, l.form_data
        FROM "ChainlistRowTaskLink" l
        JOIN "ChainlistRowTask" t ON t.id = l.row_task_id
    )
    SELECT f.kind, f.project_id, f.blueprint_id, f.step_id, field->>'type' AS folder,
        CASE jsonb_typeof(value) WHEN 'string' THEN value #>> '{}' WHEN 'object' THEN value->>'name' END AS reference
    FROM form_data f
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(f.form_data) = 'array' THEN f.form_data ELSE '[]'::jsonb END
    ) AS entries(field)
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(field->'data') = 'array' THEN field->'data' ELSE '[]'::jsonb END
    ) AS files(value)
    WHERE field->>'type' IN ('photos', 'documents')
`;

const TABLE_FORM_REFERENCES_SQL = `
    SELECT CASE WHEN fr.row_id IS NOT NULL THEN 'form' ELSE 'link' END AS kind,
        COALESCE(r.project_id, t.project_id) AS project_id,
        COALESCE(r.blueprint_id, t.blueprint_id) AS blueprint_id,
        t.step_id,
        CASE fr.type WHEN 'PHOTO' THEN 'photos' ELSE 'documents' END AS folder,
        fr.data AS reference
    FROM "ChainlistFormRecord" fr
    LEFT JOIN "ChainlistRow" r ON r.id = fr.row_id
    LEFT JOIN "ChainlistRowTaskLink" l ON l.id = fr.link_id
    LEFT JOIN "ChainlistRowTask" t ON t.id = l.row_task_id
    WHERE fr.type IN ('PHOTO', 'DOCUMENT')
`;

const JSON_STEP_REFERENCES_SQL = `
    SELECT 'step', t.project_id, t.blueprint_id, t.step_id,
        CASE attachment->>'type' WHEN 'photo' THEN 'photos' ELSE 'documents' END,
        COALESCE(attachment->>'name', attachment->>'url')
    FROM "ChainlistRowTask" t
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(t.attachments) = 'array' THEN t.attachments ELSE '[]'::jsonb END
    ) AS entries(attachment)
    WHERE attachment->>'type' IN ('photo', 'document')
`;

const TABLE_STEP_REFERENCES_SQL = `
    SELECT 'step', t.project_id, t.blueprint_id, t.step_id,
        CASE a.type WHEN 'PHOTO' THEN 'photos' ELSE 'documents' END,
        a.data
    FROM "ChainlistRowTaskAttachment" a
    JOIN "ChainlistRowTask" t ON t.id = a.task_id
    WHERE a.type IN ('PHOTO', 'DOCUMENT')
`;

export const JSON_COLUMNS_SQL = `
    SELECT table_name::text AS kind FROM information_schema.columns
    WHERE table_schema = current_schema()
        AND ((table_name = 'ChainlistRow' AND column_name = 'form_data')
            OR (table_name = 'ChainlistRowTask' AND column_name = 'attachments'))
`;

export interface JsonColumns {
    forms: boolean;
    attachments: boolean;
}

export const referencesSql = ({ forms, attachments }: JsonColumns): string =>
    `${forms ? JSON_FORM_REFERENCES_SQL : TABLE_FORM_REFERENCES_SQL} UNION ${
        attachments ? JSON_STEP_REFERENCES_SQL : TABLE_STEP_REFERENCES_SQL
    }`;

const SAFE_ID = /^[a-z0-9_-]+$/i;
const FILE_NAME = /(?:^|\/)(\d{26}\.(webp|pdf))(?:\/show)?\/?(?:[?#].*)?$/;
const EXTENSIONS: Record<FileFolder, string> = { photos: 'webp', documents: 'pdf' };
const CONCURRENCY = 8;

export const UPLOADS_DIR = path.join(__dirname, '../../uploads');

export const fileNameOf = (reference: string | null, folder: FileFolder): string | null => {
    const match = reference ? FILE_NAME.exec(reference) : null;
    return match && match[2] === EXTENSIONS[folder] ? match[1]! : null;
};

const formSources = (projectId: string, folder: FileFolder, name: string) => [
    `chainlists/forms/${folder}/${name}`,
    `chainlists/form/${folder}/${name}`,
    `chainlists/${projectId}/forms/${folder}/${name}`,
];

const stepSources = (projectId: string, folder: FileFolder, name: string) => [
    `chainlists/tasks/${folder}/${name}`,
    `chainlists/${projectId}/steps/${folder}/${name}`,
];

export const legacySources = (kind: ReferenceKind, projectId: string, folder: FileFolder, name: string): string[] =>
    kind === 'step'
        ? [...stepSources(projectId, folder, name), ...formSources(projectId, folder, name)]
        : [...formSources(projectId, folder, name), ...stepSources(projectId, folder, name)];

export const destinationOf = (reference: FileReference, name: string): string =>
    reference.kind === 'form'
        ? `chainlists/${reference.project_id}/${reference.blueprint_id}/${reference.folder}/${name}`
        : `chainlists/${reference.project_id}/${reference.blueprint_id}/${reference.step_id}/${reference.folder}/${name}`;

const isMissing = (error: unknown): boolean =>
    (BlobError.is(error) && error.code === 'not_found') || (error as NodeJS.ErrnoException)?.code === 'ENOENT';

export const blobStore = (bucket: Bucket): FileStore => ({
    size: async (key) => {
        try {
            return (await bucket.info(key)).size;
        } catch (error) {
            if (isMissing(error)) return null;
            throw error;
        }
    },
    copy: async (from, to) => {
        await bucket.copy(from, to);
    },
    remove: async (key) => {
        try {
            await bucket.del(key);
        } catch (error) {
            if (!isMissing(error)) throw error;
        }
    },
});

export const localStore = (root: string): FileStore => {
    const resolve = (key: string) => path.join(root, key);
    return {
        size: async (key) => {
            try {
                return (await fs.promises.stat(resolve(key))).size;
            } catch (error) {
                if (isMissing(error)) return null;
                throw error;
            }
        },
        copy: async (from, to) => {
            await fs.promises.mkdir(path.dirname(resolve(to)), { recursive: true });
            await fs.promises.copyFile(resolve(from), resolve(to));
        },
        remove: async (key) => {
            try {
                await fs.promises.unlink(resolve(key));
            } catch (error) {
                if (!isMissing(error)) throw error;
            }
        },
    };
};

interface Destination {
    key: string;
    sources: string[];
}

const runPool = async <T>(items: T[], work: (item: T) => Promise<void>): Promise<void> => {
    let next = 0;
    const worker = async () => {
        while (next < items.length) await work(items[next++]!);
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, worker));
};

export const moveChainlistFiles = async (
    query: ReferenceQuery,
    store: FileStore,
    options: MoveOptions = {},
    log: MoveLogger = console,
): Promise<MoveSummary> => {
    const present = new Set((await query(JSON_COLUMNS_SQL)).map(({ kind }) => kind as string));
    const references = await query(
        referencesSql({ forms: present.has('ChainlistRow'), attachments: present.has('ChainlistRowTask') }),
    );
    const summary: MoveSummary = {
        references: references.length,
        destinations: 0,
        copied: 0,
        present: 0,
        missing: 0,
        failed: 0,
        skipped: 0,
        deleted: 0,
    };

    const destinations = new Map<string, Destination>();
    const unsafeSources = new Set<string>();
    for (const reference of references) {
        const name = fileNameOf(reference.reference, reference.folder);
        if (!name) continue;
        const ids = [
            reference.project_id,
            reference.blueprint_id,
            ...(reference.kind === 'form' ? [] : [reference.step_id]),
        ];
        if (!ids.every((id) => typeof id === 'string' && SAFE_ID.test(id))) {
            log.warn(`Skipped ${name}: unsafe id in ${ids.join('/')}`);
            legacySources(reference.kind, String(reference.project_id), reference.folder, name).forEach((source) =>
                unsafeSources.add(source),
            );
            summary.skipped++;
            continue;
        }
        const key = destinationOf(reference, name);
        if (!destinations.has(key)) {
            destinations.set(key, {
                key,
                sources: legacySources(reference.kind, reference.project_id, reference.folder, name),
            });
        }
    }
    summary.destinations = destinations.size;

    const sizes = new Map<string, Promise<number | null>>();
    const sizeOf = (key: string) => {
        let size = sizes.get(key);
        if (!size) {
            size = store.size(key);
            sizes.set(key, size);
        }
        return size;
    };

    const verified = new Set<string>();
    await runPool([...destinations.values()], async ({ key, sources }) => {
        try {
            let source: string | null = null;
            let sourceSize: number | null = null;
            for (const candidate of sources) {
                sourceSize = await sizeOf(candidate);
                if (sourceSize !== null) {
                    source = candidate;
                    break;
                }
            }
            const destinationSize = await sizeOf(key);
            if (source === null) {
                if (destinationSize === null) {
                    log.warn(`Missing ${key}: no legacy copy found`);
                    summary.missing++;
                } else {
                    summary.present++;
                    verified.add(key);
                }
                return;
            }
            if (destinationSize === sourceSize) {
                summary.present++;
                verified.add(key);
                return;
            }
            if (options.dryRun) {
                log.info(`Would copy ${source} to ${key}`);
                summary.copied++;
                return;
            }
            await store.copy(source, key);
            const copiedSize = await store.size(key);
            sizes.set(key, Promise.resolve(copiedSize));
            if (copiedSize !== sourceSize) {
                log.warn(`Size mismatch after copying ${source} to ${key}`);
                summary.failed++;
                return;
            }
            summary.copied++;
            verified.add(key);
        } catch (error) {
            log.warn(`Failed ${key}: ${(error as Error).message}`);
            summary.failed++;
        }
    });

    if (options.deleteLegacy) {
        const blocked = new Set<string>([...destinations.keys(), ...unsafeSources]);
        for (const destination of destinations.values()) {
            if (!verified.has(destination.key)) destination.sources.forEach((source) => blocked.add(source));
        }
        const removable = new Set<string>();
        for (const destination of destinations.values()) {
            if (!verified.has(destination.key)) continue;
            for (const source of destination.sources) if (!blocked.has(source)) removable.add(source);
        }
        await runPool([...removable], async (key) => {
            try {
                if ((await sizeOf(key)) === null) return;
                if (options.dryRun) log.info(`Would delete ${key}`);
                else await store.remove(key);
                summary.deleted++;
            } catch (error) {
                log.warn(`Failed to delete ${key}: ${(error as Error).message}`);
                summary.failed++;
            }
        });
    }

    return summary;
};

const FLAGS = ['--dry-run', '--delete-legacy'];
const UNDEFINED_TABLE = '42P01';

const databaseUrl = (): string => {
    const host = process.env.DB_DIRECT_HOST || process.env.DB_HOST;
    const port = process.env.DB_DIRECT_PORT || process.env.DB_PORT;
    return (
        `postgresql://${process.env.DB_USER}:${encodeURIComponent(process.env.DB_PASSWORD ?? '')}` +
        `@${host}:${port}/${process.env.DB_NAME}${process.env.DB_SSL === 'true' ? '?sslmode=require' : ''}`
    );
};

const run = async (): Promise<void> => {
    const args = process.argv.slice(2);
    const unknown = args.filter((arg) => !FLAGS.includes(arg));
    if (unknown.length > 0) throw new Error(`Unknown arguments: ${unknown.join(' ')}`);
    if (process.env.NODE_ENV !== 'production') {
        dotenv.config({ path: path.join(__dirname, '../../.env'), quiet: true });
    }

    const { blob } = require('../config/storage.config') as typeof import('../config/storage.config');
    const store = blob ? blobStore(blob) : localStore(UPLOADS_DIR);
    const client = new Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 15_000 });
    await client.connect();
    try {
        const options = { dryRun: args.includes('--dry-run'), deleteLegacy: args.includes('--delete-legacy') };
        const summary = await moveChainlistFiles(
            async (sql) => {
                try {
                    return (await client.query<FileReference>(sql)).rows;
                } catch (error) {
                    if ((error as { code?: string }).code === UNDEFINED_TABLE) return [];
                    throw error;
                }
            },
            store,
            options,
        );
        console.info(
            `${options.dryRun ? '[dry run] ' : ''}Chainlist files (${blob ? 'bucket' : 'local'}): ` +
                `${summary.references} references, ${summary.destinations} destinations, ` +
                `${summary.copied} copied, ${summary.present} already present, ${summary.missing} missing, ` +
                `${summary.failed} failed, ${summary.skipped} skipped` +
                (options.deleteLegacy ? `, ${summary.deleted} legacy files deleted` : ''),
        );
    } finally {
        await client.end();
    }
};

if (typeof require !== 'undefined' && require.main === module) {
    run().catch((error: unknown) => {
        console.error(error);
        process.exitCode = 1;
    });
}
