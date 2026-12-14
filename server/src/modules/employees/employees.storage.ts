import path from 'path';
import sharp from 'sharp';
import { err } from 'util/errors.util';
import { putStoredFile } from 'util/file.util';
import { enqueueFileDeletions } from 'util/fileDeletionQueue.util';
import logger from 'util/logger.util';
import type { StoredFile } from 'util/file.util';

type UploadedFile = Express.Multer.File;

const EMPLOYEES_DIR = path.join(__dirname, '../../../uploads/employees');

export type ReadAttachmentType = 'avatar' | 'photo';
type EmployeeFolder = ReadAttachmentType | 'documents';

const EMPLOYEE_CONTENT_TYPE: Record<EmployeeFolder, string> = {
    avatar: 'image/webp',
    photo: 'image/webp',
    documents: 'application/pdf',
};

const employeeFile = (employeeId: string, folder: EmployeeFolder, filename: string): StoredFile => ({
    key: `employees/${employeeId}/${folder}/${filename}`,
    path: path.join(EMPLOYEES_DIR, employeeId, folder, filename),
    contentType: EMPLOYEE_CONTENT_TYPE[folder],
});

const generateFilename = (ext: string): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${ext}`;
};

const parseFilename = (url: string, ext: string): string => {
    const match = url.match(new RegExp(`([^/]+\\.${ext})(?:/show)?(?:\\?.*)?$`));
    if (!match) throw new Error('Provided file URL is invalid.');
    return match[1]!;
};

const safeFilename = (filename: string, ext: 'webp' | 'pdf'): string => {
    if (!new RegExp(`^\\d{26}\\.${ext}$`).test(filename)) throw err('File could not be found.', 404);
    return filename;
};

export const resolveAttachmentFile = (employeeId: string, type: ReadAttachmentType, filename: string): StoredFile =>
    employeeFile(employeeId, type, safeFilename(filename, 'webp'));

export const resolveEmployeeRecordFile = (employeeId: string, filename: string): StoredFile =>
    employeeFile(employeeId, 'documents', safeFilename(filename, 'pdf'));

const buildLocalUrl = (employeeId: string, type: ReadAttachmentType, filename: string): string =>
    `/api/v1/employees/${employeeId}/upload/${type}/${filename}/show`;

const processImage = (buffer: Buffer): Promise<Buffer> =>
    sharp(buffer).rotate().resize(128, 128, { fit: 'cover', position: 'centre' }).webp({ quality: 85 }).toBuffer();

const processPhoto = (buffer: Buffer): Promise<Buffer> =>
    sharp(buffer).rotate().resize(1080, 1080, { fit: 'cover', position: 'centre' }).webp({ quality: 90 }).toBuffer();

export const uploadAvatar = async (file: UploadedFile, employeeId: string): Promise<string> => {
    const [processed, photo] = await Promise.all([processImage(file.buffer), processPhoto(file.buffer)]);
    const filename = generateFilename('webp');

    await Promise.all([
        putStoredFile(employeeFile(employeeId, 'avatar', filename), processed),
        putStoredFile(employeeFile(employeeId, 'photo', filename), photo),
    ]);

    return buildLocalUrl(employeeId, 'avatar', filename);
};

export const queueAvatarDeletion = async (employeeId: string, url: string): Promise<void> => {
    const filename = parseFilename(url, 'webp');
    await enqueueFileDeletions([
        employeeFile(employeeId, 'avatar', filename),
        employeeFile(employeeId, 'photo', filename),
    ]);
};

const buildRecordUrl = (employeeId: string, filename: string): string =>
    `/api/v1/employees/${employeeId}/records/${filename}/show`;

export const saveEmployeeRecordFile = async (file: UploadedFile, employeeId: string): Promise<string> => {
    const filename = generateFilename('pdf');
    await putStoredFile(employeeFile(employeeId, 'documents', filename), file.buffer);
    return buildRecordUrl(employeeId, filename);
};

export const queueEmployeeRecordFileDeletions = (employeeId: string, urls: string[]): Promise<void> =>
    enqueueFileDeletions(
        urls.flatMap((url) => {
            try {
                return [employeeFile(employeeId, 'documents', parseFilename(url, 'pdf'))];
            } catch {
                logger.warn(`[Storage] Could not queue an invalid record attachment URL for employee ${employeeId}.`);
                return [];
            }
        }),
    );
