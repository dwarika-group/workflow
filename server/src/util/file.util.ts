import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { ReadableStream as WebReadableStream } from 'stream/web';
import type { Response } from 'express';
import { BlobError } from '@upstash/blob';
import { blob } from 'config/storage.config';
import { sendError } from 'util/response.util';

export interface StoredFile {
    key: string;
    path: string;
    contentType: string;
}

export const generateFilename = (ext: string): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${ext}`;
};

const isMissing = (e: unknown): boolean => e instanceof BlobError && e.code === 'not_found';

export const putStoredFile = async (file: StoredFile, buffer: Buffer): Promise<void> => {
    if (blob) {
        await blob.put(file.key, buffer, { contentType: file.contentType });
        return;
    }
    await fs.promises.mkdir(path.dirname(file.path), { recursive: true });
    await fs.promises.writeFile(file.path, buffer);
};

export const putStoredFileFromPath = async (file: StoredFile, source: string, size: number): Promise<void> => {
    if (blob) {
        const body = Readable.toWeb(fs.createReadStream(source)) as ReadableStream<Uint8Array>;
        await blob.put(file.key, body, { contentType: file.contentType, size });
        return;
    }
    await fs.promises.mkdir(path.dirname(file.path), { recursive: true });
    await fs.promises.copyFile(source, file.path);
};

export const copyStoredFile = async (from: StoredFile, to: StoredFile): Promise<void> => {
    if (blob) {
        await blob.copy(from.key, to.key);
        return;
    }
    await fs.promises.mkdir(path.dirname(to.path), { recursive: true });
    await fs.promises.copyFile(from.path, to.path);
};

const encodeDispositionName = (name: string): string =>
    encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export const contentDisposition = (name: string): string =>
    `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeDispositionName(name)}`;

const sendLocalFile = (res: Response, file: StoredFile, downloadAs?: string): Promise<void> =>
    new Promise((resolve) => {
        const done = (error?: Error) => {
            if (error && !res.headersSent) sendError(res).message('File could not be found.').code(404).send();
            resolve();
        };
        res.type(file.contentType);
        if (downloadAs === undefined) return res.sendFile(file.path, done);
        res.setHeader('Content-Disposition', contentDisposition(downloadAs));
        res.sendFile(file.path, { cacheControl: false, headers: { 'Cache-Control': 'private, no-store' } }, done);
    });

export const sendStoredFile = async (res: Response, file: StoredFile, downloadAs?: string): Promise<void> => {
    if (!blob) return sendLocalFile(res, file, downloadAs);

    try {
        const download = await blob.get(file.key);
        res.status(200);
        res.setHeader('Content-Type', file.contentType);
        if (downloadAs !== undefined) res.setHeader('Content-Disposition', contentDisposition(downloadAs));
        res.setHeader('Content-Length', String(download.size));
        res.setHeader('Cache-Control', downloadAs === undefined ? 'private, max-age=86400' : 'private, no-store');
        await pipeline(Readable.fromWeb(download.body as unknown as WebReadableStream), res);
    } catch (e) {
        if (res.headersSent) {
            res.destroy();
            return;
        }
        if (isMissing(e)) {
            sendError(res).message('File could not be found.').code(404).send();
            return;
        }
        throw e;
    }
};
