import { describe, it, expect } from 'vitest';
import { BlobError, type Bucket } from '@upstash/blob';
import {
    blobStore,
    fileNameOf,
    moveChainlistFiles,
    type FileReference,
    type MoveLogger,
} from '../../src/scripts/moveChainlistFiles';

const P = 'cmproject0001';
const B = 'cmblueprint001';
const B2 = 'cmblueprint002';
const S = 'cmstep0000001';
const T = 'cmtask0000001';
const PHOTO = '12345678901234567890123456.webp';
const OTHER = '22345678901234567890123456.webp';
const DOC = '32345678901234567890123456.pdf';
const STEP_PHOTO = '42345678901234567890123456.webp';
const LINK_PHOTO = '52345678901234567890123456.webp';

const memoryBucket = (initial: Record<string, number>) => {
    const keys = new Map(Object.entries(initial));
    const broken = new Set<string>();
    const bucket = {
        info: async (key: string) => {
            const size = keys.get(key);
            if (size === undefined) throw new BlobError('not_found');
            return { path: key, size };
        },
        copy: async (from: string, to: string) => {
            const size = keys.get(from);
            if (size === undefined) throw new BlobError('not_found');
            keys.set(to, broken.has(to) ? size - 1 : size);
            return { path: to, size };
        },
        del: async (key: string) => {
            if (!keys.delete(key)) throw new BlobError('not_found');
        },
    };
    return { keys, broken, store: blobStore(bucket as unknown as Bucket) };
};

const recorder = () => {
    const warnings: string[] = [];
    const log: MoveLogger = { info: () => undefined, warn: (message) => warnings.push(message) };
    return { warnings, log };
};

const form = (reference: string, folder: FileReference['folder'] = 'photos', blueprint = B): FileReference => ({
    kind: 'form',
    project_id: P,
    blueprint_id: blueprint,
    step_id: null,
    folder,
    reference,
});

const step = (reference: string, kind: 'step' | 'link' = 'step'): FileReference => ({
    kind,
    project_id: P,
    blueprint_id: B,
    step_id: S,
    folder: 'photos',
    reference,
});

const legacyReferences = (): FileReference[] => [
    form(`/api/v1/chainlists/projects/${P}/blueprints/${B}/form/uploads/photo/${PHOTO}/show`),
    form(`/api/v1/chainlists/project/${P}/blueprint/${B}/form/upload/photo/${OTHER}/show`),
    form(`documents/${DOC}`, 'documents'),
    step(`/api/v1/chainlists/project/${P}/task/${T}/upload/photo/${STEP_PHOTO}/show`),
    step(`/api/v1/chainlists/projects/${P}/blueprints/${B2}/form/uploads/photo/${LINK_PHOTO}/show`, 'link'),
];

const legacyKeys = () => ({
    [`chainlists/forms/photos/${PHOTO}`]: 10,
    [`chainlists/form/photos/${OTHER}`]: 11,
    [`chainlists/${P}/forms/documents/${DOC}`]: 12,
    [`chainlists/tasks/photos/${STEP_PHOTO}`]: 13,
    [`chainlists/forms/photos/${LINK_PHOTO}`]: 14,
});

const destinations = {
    [`chainlists/${P}/${B}/photos/${PHOTO}`]: 10,
    [`chainlists/${P}/${B}/photos/${OTHER}`]: 11,
    [`chainlists/${P}/${B}/documents/${DOC}`]: 12,
    [`chainlists/${P}/${B}/${S}/photos/${STEP_PHOTO}`]: 13,
    [`chainlists/${P}/${B}/${S}/photos/${LINK_PHOTO}`]: 14,
};

describe('fileNameOf', () => {
    it('reads the name from every stored shape', () => {
        expect(fileNameOf(`/api/v1/chainlists/projects/${P}/tasks/${T}/uploads/photo/${PHOTO}/show`, 'photos')).toBe(
            PHOTO,
        );
        expect(fileNameOf(`photos/${PHOTO}`, 'photos')).toBe(PHOTO);
        expect(fileNameOf(PHOTO, 'photos')).toBe(PHOTO);
        expect(fileNameOf(`documents/${DOC}`, 'documents')).toBe(DOC);
    });

    it('ignores values without a stored name', () => {
        expect(fileNameOf(`photos/${PHOTO}`, 'documents')).toBeNull();
        expect(fileNameOf('blob:http://localhost/abc', 'photos')).toBeNull();
        expect(fileNameOf('test-record-abc.pdf', 'documents')).toBeNull();
        expect(fileNameOf(null, 'photos')).toBeNull();
    });
});

describe('moveChainlistFiles', () => {
    it('copies legacy files into the folders of their rows and steps', async () => {
        const { keys, store } = memoryBucket(legacyKeys());
        const { warnings, log } = recorder();

        const summary = await moveChainlistFiles(async () => legacyReferences(), store, {}, log);

        expect(warnings).toEqual([]);
        expect(summary).toMatchObject({ references: 5, destinations: 5, copied: 5, present: 0, missing: 0, failed: 0 });
        expect(Object.fromEntries(keys)).toEqual({ ...legacyKeys(), ...destinations });
    });

    it('does nothing more on a second run', async () => {
        const { keys, store } = memoryBucket(legacyKeys());
        const { log } = recorder();
        await moveChainlistFiles(async () => legacyReferences(), store, {}, log);
        const before = Object.fromEntries(keys);

        const summary = await moveChainlistFiles(async () => legacyReferences(), store, {}, log);

        expect(summary).toMatchObject({ copied: 0, present: 5, missing: 0, failed: 0 });
        expect(Object.fromEntries(keys)).toEqual(before);
    });

    it('reads converted names and project folders the same way', async () => {
        const { keys, store } = memoryBucket({
            [`chainlists/${P}/forms/photos/${PHOTO}`]: 10,
            [`chainlists/${P}/steps/photos/${STEP_PHOTO}`]: 13,
        });
        const { log } = recorder();

        const summary = await moveChainlistFiles(
            async () => [form(PHOTO), step(`photos/${STEP_PHOTO}`)],
            store,
            {},
            log,
        );

        expect(summary).toMatchObject({ copied: 2, missing: 0 });
        expect(keys.get(`chainlists/${P}/${B}/photos/${PHOTO}`)).toBe(10);
        expect(keys.get(`chainlists/${P}/${B}/${S}/photos/${STEP_PHOTO}`)).toBe(13);
    });

    it('makes one copy for every blueprint that references a name', async () => {
        const { keys, store } = memoryBucket({ [`chainlists/forms/photos/${PHOTO}`]: 10 });
        const { log } = recorder();

        await moveChainlistFiles(async () => [form(PHOTO), form(PHOTO, 'photos', B2), form(PHOTO)], store, {}, log);

        expect(keys.get(`chainlists/${P}/${B}/photos/${PHOTO}`)).toBe(10);
        expect(keys.get(`chainlists/${P}/${B2}/photos/${PHOTO}`)).toBe(10);
    });

    it('warns and continues when a file is missing everywhere', async () => {
        const { keys, store } = memoryBucket({ [`chainlists/forms/photos/${OTHER}`]: 11 });
        const { warnings, log } = recorder();

        const summary = await moveChainlistFiles(async () => [form(PHOTO), form(OTHER)], store, {}, log);

        expect(summary).toMatchObject({ copied: 1, missing: 1 });
        expect(warnings).toEqual([expect.stringContaining(PHOTO)]);
        expect(keys.get(`chainlists/${P}/${B}/photos/${OTHER}`)).toBe(11);
    });

    it('finishes without references', async () => {
        const { store } = memoryBucket({});
        const { warnings, log } = recorder();

        const summary = await moveChainlistFiles(async () => [], store, { deleteLegacy: true }, log);

        expect(warnings).toEqual([]);
        expect(summary).toEqual({
            references: 0,
            destinations: 0,
            copied: 0,
            present: 0,
            missing: 0,
            failed: 0,
            skipped: 0,
            deleted: 0,
        });
    });

    it('changes nothing on a dry run', async () => {
        const { keys, store } = memoryBucket(legacyKeys());
        const { log } = recorder();

        const summary = await moveChainlistFiles(async () => legacyReferences(), store, { dryRun: true }, log);

        expect(summary).toMatchObject({ copied: 5 });
        expect(Object.fromEntries(keys)).toEqual(legacyKeys());
    });

    it('skips references with unsafe ids', async () => {
        const { keys, store } = memoryBucket({ [`chainlists/forms/photos/${PHOTO}`]: 10 });
        const { warnings, log } = recorder();

        const summary = await moveChainlistFiles(
            async () => [{ ...form(PHOTO), blueprint_id: '../escape' }],
            store,
            { deleteLegacy: true },
            log,
        );

        expect(summary).toMatchObject({ skipped: 1, destinations: 0, deleted: 0 });
        expect(warnings).toHaveLength(1);
        expect([...keys.keys()]).toEqual([`chainlists/forms/photos/${PHOTO}`]);
    });

    it('deletes only legacy keys whose every destination is verified', async () => {
        const { keys, broken, store } = memoryBucket(legacyKeys());
        const { log } = recorder();
        broken.add(`chainlists/${P}/${B2}/photos/${PHOTO}`);

        const summary = await moveChainlistFiles(
            async () => [...legacyReferences(), form(PHOTO, 'photos', B2)],
            store,
            { deleteLegacy: true },
            log,
        );

        expect(summary).toMatchObject({ copied: 5, failed: 1, deleted: 4 });
        expect(keys.has(`chainlists/forms/photos/${PHOTO}`)).toBe(true);
        expect(keys.has(`chainlists/form/photos/${OTHER}`)).toBe(false);
        expect(keys.has(`chainlists/tasks/photos/${STEP_PHOTO}`)).toBe(false);
        for (const [key, size] of Object.entries(destinations)) expect(keys.get(key)).toBe(size);
    });
});
