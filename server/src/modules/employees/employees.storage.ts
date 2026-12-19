import path from 'path';
import sharp from 'sharp';
import { err } from 'util/errors.util';
import { putStoredFile } from 'util/file.util';
import { claimUploadedFiles, enqueueFileDeletions, holdUploadedFiles } from 'util/fileDeletionQueue.util';
import type { FileDeletion } from 'util/fileDeletionQueue.util';
import logger from 'util/logger.util';
import type { StoredFile } from 'util/file.util';

type UploadedFile = Express.Multer.File;

const EMPLOYEES_DIR = path.join(__dirname, '../../../uploads/employees');

export type EmployeeFolder = 'avatar' | 'photo' | 'documents';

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

const employeeDeletion = (employeeId: string, folder: EmployeeFolder, filename: string): FileDeletion => {
    const { key, path: filePath } = employeeFile(employeeId, folder, filename);
    return { key, path: filePath, filename, employeeId };
};

const avatarDeletions = (employeeId: string, name: string): FileDeletion[] => [
    employeeDeletion(employeeId, 'avatar', name),
    employeeDeletion(employeeId, 'photo', name),
];

const generateFilename = (ext: string): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${ext}`;
};

const AVATAR_NAME = /^\d{26}\.webp$/;
const RECORD_NAME = /^\d{26}\.pdf$/;

const EMPLOYEE_ID = /^[a-z0-9_-]+$/i;

export const resolveEmployeeFile = (employeeId: string, folder: EmployeeFolder, filename: string): StoredFile => {
    const name = folder === 'documents' ? RECORD_NAME : AVATAR_NAME;
    if (!EMPLOYEE_ID.test(employeeId) || !name.test(filename)) throw err('File could not be found.', 404);
    return employeeFile(employeeId, folder, filename);
};

const processImage = (buffer: Buffer): Promise<Buffer> =>
    sharp(buffer).rotate().resize(128, 128, { fit: 'cover', position: 'centre' }).webp({ quality: 85 }).toBuffer();

const processPhoto = (buffer: Buffer): Promise<Buffer> =>
    sharp(buffer).rotate().resize(1080, 1080, { fit: 'cover', position: 'centre' }).webp({ quality: 90 }).toBuffer();

export const uploadAvatar = async (file: UploadedFile, employeeId: string): Promise<string> => {
    const [processed, photo] = await Promise.all([processImage(file.buffer), processPhoto(file.buffer)]);
    const filename = generateFilename('webp');
    await holdUploadedFiles(avatarDeletions(employeeId, filename));
    await Promise.all([
        putStoredFile(employeeFile(employeeId, 'avatar', filename), processed),
        putStoredFile(employeeFile(employeeId, 'photo', filename), photo),
    ]);

    return filename;
};

export const queueAvatarDeletion = async (employeeId: string, name: string): Promise<void> => {
    if (!AVATAR_NAME.test(name)) {
        logger.warn(`[Storage] Could not queue an invalid avatar name for employee ${employeeId}.`);
        return;
    }
    await enqueueFileDeletions(avatarDeletions(employeeId, name));
};

export const claimAvatarUpload = (employeeId: string, name: string): Promise<boolean> =>
    claimUploadedFiles(avatarDeletions(employeeId, name).map(({ key }) => key));

export const saveEmployeeRecordFile = async (file: UploadedFile, employeeId: string): Promise<string> => {
    const filename = generateFilename('pdf');
    await holdUploadedFiles([employeeDeletion(employeeId, 'documents', filename)]);
    await putStoredFile(employeeFile(employeeId, 'documents', filename), file.buffer);
    return filename;
};

export const queueEmployeeRecordFileDeletions = (employeeId: string, names: string[]): Promise<void> =>
    enqueueFileDeletions(
        names.flatMap((name) => {
            if (RECORD_NAME.test(name)) return [employeeDeletion(employeeId, 'documents', name)];
            logger.warn(`[Storage] Could not queue an invalid record file name for employee ${employeeId}.`);
            return [];
        }),
    );

export const claimEmployeeRecordUpload = (employeeId: string, name: string): Promise<boolean> =>
    claimUploadedFiles([employeeDeletion(employeeId, 'documents', name).key]);
