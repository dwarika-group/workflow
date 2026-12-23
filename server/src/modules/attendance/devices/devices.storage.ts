import path from 'path';
import { err } from 'util/errors.util';
import { generateFilename, putStoredFileFromPath } from 'util/file.util';
import { DEVICE_SCREENSAVER_FILE, screensaverFileProblem } from 'util/deviceScreensavers';
import type { StoredFile } from 'util/file.util';
import { claimUploadedFiles, enqueueFileDeletions, holdUploadedFiles } from 'util/fileDeletionQueue.util';
import type { FileDeletion } from 'util/fileDeletionQueue.util';
import logger from 'util/logger.util';

const ATTENDANCE_DIR = path.join(__dirname, '../../../../uploads/attendance');

const DEVICE_ID = /^[a-z0-9_-]+$/i;

export const deviceScreensaverFile = (deviceId: string, filename: string): StoredFile => ({
    key: `attendance/${deviceId}/videos/${filename}`,
    path: path.join(ATTENDANCE_DIR, deviceId, 'videos', filename),
    contentType: 'video/mp4',
});

const deviceScreensaverDeletion = (deviceId: string, filename: string): FileDeletion => {
    const { key, path: filePath } = deviceScreensaverFile(deviceId, filename);
    return { key, path: filePath, filename };
};

export const resolveDeviceScreensaverFile = (deviceId: string, filename: string): StoredFile => {
    if (!DEVICE_ID.test(deviceId) || !DEVICE_SCREENSAVER_FILE.test(filename))
        throw err('Screensaver no longer exists.', 404);
    return deviceScreensaverFile(deviceId, filename);
};

export const checkDeviceScreensaverFile = (file: Express.Multer.File): void => {
    const problem = screensaverFileProblem({ type: file.mimetype, size: file.size });
    if (problem) throw err(problem, 415);
};

export const saveDeviceScreensaverFile = async (file: Express.Multer.File, deviceId: string): Promise<string> => {
    const filename = generateFilename('mp4');
    await holdUploadedFiles([deviceScreensaverDeletion(deviceId, filename)]);
    await putStoredFileFromPath(deviceScreensaverFile(deviceId, filename), file.path, file.size);
    return filename;
};

export const claimDeviceScreensaverUpload = (deviceId: string, name: string): Promise<boolean> =>
    claimUploadedFiles([deviceScreensaverDeletion(deviceId, name).key]);

export const queueDeviceScreensaverDeletions = (deviceId: string, names: readonly string[]): Promise<void> =>
    enqueueFileDeletions(
        names.flatMap((name) => {
            if (DEVICE_SCREENSAVER_FILE.test(name)) return [deviceScreensaverDeletion(deviceId, name)];
            logger.warn(`[Storage] Could not queue an invalid screensaver name for device ${deviceId}.`);
            return [];
        }),
    );

export const queueDeviceFolderDeletion = (deviceId: string): Promise<void> => {
    if (!DEVICE_ID.test(deviceId)) {
        logger.warn(`[Storage] Could not queue an invalid device folder.`);
        return Promise.resolve();
    }
    return enqueueFileDeletions([
        { key: `attendance/${deviceId}/`, path: path.join(ATTENDANCE_DIR, deviceId), prefix: true },
    ]);
};
