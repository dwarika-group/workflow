import fs from 'fs';
import os from 'os';
import path from 'path';
import { PassThrough } from 'stream';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BlobError } from '@upstash/blob';
import type { Response } from 'express';
import type { StoredFile } from 'util/file.util';

const fakeResponse = () => {
    const res = Object.assign(new PassThrough(), {
        statusCode: 200,
        headersSent: false,
        status: vi.fn(function (this: unknown, code: number) {
            (this as { statusCode: number }).statusCode = code;
            return this;
        }),
        setHeader: vi.fn(),
        json: vi.fn(),
        type: vi.fn(),
        sendFile: vi.fn(),
    });
    return res as unknown as Response & typeof res;
};

const readAll = async (res: PassThrough): Promise<string> => {
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(Buffer.from(chunk));
    return Buffer.concat(chunks).toString();
};

describe('stored files on Upstash Blob', () => {
    const bucket = { put: vi.fn(), copy: vi.fn(), del: vi.fn(), get: vi.fn() };
    const file: StoredFile = { key: 'chainlists/tasks/photos/a.webp', path: '/unused', contentType: 'image/webp' };
    let files: typeof import('util/file.util');

    beforeEach(async () => {
        vi.resetModules();
        Object.values(bucket).forEach((fn) => fn.mockReset());
        vi.doMock('config/storage.config', () => ({ blob: bucket }));
        files = await import('util/file.util');
    });

    it('writes, copies and deletes by key', async () => {
        const data = Buffer.from('bytes');
        await files.putStoredFile(file, data);
        expect(bucket.put).toHaveBeenCalledWith(file.key, data, { contentType: 'image/webp' });

        const target = { ...file, key: 'chainlists/tasks/photos/b.webp' };
        await files.copyStoredFile(file, target);
        expect(bucket.copy).toHaveBeenCalledWith(file.key, target.key);

        bucket.del.mockResolvedValue(undefined);
        await files.deleteStoredFile(file);
        expect(bucket.del).toHaveBeenCalledWith(file.key);
    });

    it('ignores a missing object on delete but rethrows other failures', async () => {
        bucket.del.mockRejectedValueOnce(new BlobError('not_found'));
        await expect(files.deleteStoredFile(file)).resolves.toBeUndefined();

        bucket.del.mockRejectedValueOnce(new BlobError('forbidden'));
        await expect(files.deleteStoredFile(file)).rejects.toThrow();
    });

    it('streams the object with its type and length', async () => {
        bucket.get.mockResolvedValue({ size: 5, body: new Response('hello').body });
        const res = fakeResponse();
        const body = readAll(res);

        await files.sendStoredFile(res, file);

        expect(bucket.get).toHaveBeenCalledWith(file.key);
        expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'image/webp');
        expect(res.setHeader).toHaveBeenCalledWith('Content-Length', '5');
        expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'private, max-age=86400');
        expect(await body).toBe('hello');
    });

    it('answers 404 for a missing object', async () => {
        bucket.get.mockRejectedValue(new BlobError('not_found'));
        const res = fakeResponse();

        await files.sendStoredFile(res, file);

        expect(res.status).toHaveBeenCalledWith(404);
        expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
    });

    it('lets unexpected storage errors reach the error handler', async () => {
        bucket.get.mockRejectedValue(new BlobError('unauthorized'));
        await expect(files.sendStoredFile(fakeResponse(), file)).rejects.toThrow();
    });
});

describe('stored files on local disk', () => {
    let dir: string;
    let files: typeof import('util/file.util');

    beforeEach(async () => {
        dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stored-files-'));
        vi.resetModules();
        vi.doMock('config/storage.config', () => ({ blob: null }));
        files = await import('util/file.util');
    });

    afterEach(() => {
        fs.rmSync(dir, { recursive: true, force: true });
    });

    const stored = (name: string): StoredFile => ({
        key: `unused/${name}`,
        path: path.join(dir, 'nested', name),
        contentType: 'application/pdf',
    });

    it('creates folders on write and copy, and removes quietly', async () => {
        const source = stored('a.pdf');
        const copy = stored('b.pdf');

        await files.putStoredFile(source, Buffer.from('pdf'));
        await files.copyStoredFile(source, copy);
        expect(fs.readFileSync(copy.path, 'utf8')).toBe('pdf');

        await files.deleteStoredFile(source);
        await files.deleteStoredFile(source);
        expect(fs.existsSync(source.path)).toBe(false);
        expect(fs.existsSync(copy.path)).toBe(true);
    });

    it('serves the file through sendFile and answers 404 when it fails', async () => {
        const missing = stored('missing.pdf');
        const res = fakeResponse();
        res.sendFile.mockImplementation((_path: string, done: (error?: Error) => void) => done(new Error('ENOENT')));

        await files.sendStoredFile(res, missing);

        expect(res.type).toHaveBeenCalledWith('application/pdf');
        expect(res.sendFile).toHaveBeenCalledWith(missing.path, expect.any(Function));
        expect(res.status).toHaveBeenCalledWith(404);
    });
});
