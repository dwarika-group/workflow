import path from 'path';
import { err } from 'util/errors.util';
import { generateFilename, putStoredFileFromPath } from 'util/file.util';
import type { StoredFile } from 'util/file.util';
import { claimUploadedFiles, enqueueFileDeletions, holdUploadedFiles } from 'util/fileDeletionQueue.util';
import type { FileDeletion } from 'util/fileDeletionQueue.util';
import logger from 'util/logger.util';
import { STORAGE_NAME_MAX } from 'util/storageLimits';
import { STORAGE_FILE, STORAGE_MIME, STORAGE_MIME_FALLBACK } from './storage.constants';

const STORAGE_DIR = path.join(__dirname, '../../../uploads/storage');

const EMPLOYEE_ID = /^[a-z0-9_-]+$/i;

export interface StorageUpload {
    data: string;
    name: string;
    mime: string;
    size: number;
}

export const storageFile = (employeeId: string, data: string, contentType: string): StoredFile => ({
    key: `storage/${employeeId}/${data}`,
    path: path.join(STORAGE_DIR, employeeId, data),
    contentType,
});

const storageDeletion = (employeeId: string, data: string): FileDeletion => {
    const { key, path: filePath } = storageFile(employeeId, data, STORAGE_MIME_FALLBACK);
    return { key, path: filePath, filename: data };
};

export const resolveStorageFile = (employeeId: string, data: string, contentType: string): StoredFile => {
    if (!EMPLOYEE_ID.test(employeeId) || !STORAGE_FILE.test(data)) throw err('File could not be found.', 404);
    return storageFile(employeeId, data, contentType);
};

export const storageExtension = (originalName: string): string =>
    /\.([a-z0-9]{1,10})$/i.exec(originalName)?.[1]?.toLowerCase() ?? 'bin';

export const storageDisplayName = (originalName: string): string => {
    const name = originalName.replace(/[\u0000-\u001f\u007f]/g, '').trim() || 'Untitled';
    if (name.length <= STORAGE_NAME_MAX) return name;
    const ext = /\.[^.]{1,10}$/.exec(name)?.[0] ?? '';
    return name.slice(0, STORAGE_NAME_MAX - ext.length) + ext;
};

export const storageMime = (mimetype: string): string =>
    mimetype.length <= 100 && STORAGE_MIME.test(mimetype) ? mimetype.toLowerCase() : STORAGE_MIME_FALLBACK;

export const queueStorageFileDeletions = (employeeId: string, datas: readonly string[]): Promise<void> =>
    enqueueFileDeletions(
        datas.flatMap((data) => {
            if (EMPLOYEE_ID.test(employeeId) && STORAGE_FILE.test(data)) return [storageDeletion(employeeId, data)];
            logger.warn(`[Storage] Could not queue an invalid storage file name for employee ${employeeId}.`);
            return [];
        }),
    );

export const saveStorageFiles = async (employeeId: string, files: Express.Multer.File[]): Promise<StorageUpload[]> => {
    const uploads = files.map((file) => ({
        data: generateFilename(storageExtension(file.originalname)),
        name: storageDisplayName(file.originalname),
        mime: storageMime(file.mimetype),
        size: file.size,
        path: file.path,
    }));
    await holdUploadedFiles(uploads.map(({ data }) => storageDeletion(employeeId, data)));
    const results = await Promise.allSettled(
        uploads.map((upload) =>
            putStoredFileFromPath(storageFile(employeeId, upload.data, upload.mime), upload.path, upload.size),
        ),
    );
    const failure = results.find((result) => result.status === 'rejected');
    if (failure) {
        await queueStorageFileDeletions(
            employeeId,
            uploads.map(({ data }) => data),
        );
        throw failure.reason;
    }
    return uploads.map(({ path: _path, ...upload }) => upload);
};

export const claimStorageUploads = (employeeId: string, datas: readonly string[]): Promise<boolean> =>
    claimUploadedFiles(datas.map((data) => storageDeletion(employeeId, data).key));
