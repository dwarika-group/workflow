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

const isMissing = (e: unknown): boolean => e instanceof BlobError && e.code === 'not_found';

export const putStoredFile = async (file: StoredFile, buffer: Buffer): Promise<void> => {
    if (blob) {
        await blob.put(file.key, buffer, { contentType: file.contentType });
        return;
    }
    await fs.promises.mkdir(path.dirname(file.path), { recursive: true });
    await fs.promises.writeFile(file.path, buffer);
};

export const copyStoredFile = async (from: StoredFile, to: StoredFile): Promise<void> => {
    if (blob) {
        await blob.copy(from.key, to.key);
        return;
    }
    await fs.promises.mkdir(path.dirname(to.path), { recursive: true });
    await fs.promises.copyFile(from.path, to.path);
};

export const deleteStoredFile = async (file: StoredFile): Promise<void> => {
    if (blob) {
        await blob.del(file.key).catch((e: unknown) => {
            if (!isMissing(e)) throw e;
        });
        return;
    }
    await fs.promises.unlink(file.path).catch(() => {});
};

const sendLocalFile = (res: Response, file: StoredFile): Promise<void> =>
    new Promise((resolve) => {
        res.type(file.contentType);
        res.sendFile(file.path, (error) => {
            if (error && !res.headersSent) sendError(res).message('File could not be found.').code(404).send();
            resolve();
        });
    });

export const sendStoredFile = async (res: Response, file: StoredFile): Promise<void> => {
    if (!blob) return sendLocalFile(res, file);

    try {
        const download = await blob.get(file.key);
        res.status(200);
        res.setHeader('Content-Type', file.contentType);
        res.setHeader('Content-Length', String(download.size));
        res.setHeader('Cache-Control', 'private, max-age=86400');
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
