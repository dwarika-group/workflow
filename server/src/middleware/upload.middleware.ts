import fs from 'fs';
import os from 'os';
import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { err } from 'util/errors.util';
import type { HttpError } from 'util/errors.util';
import { DEVICE_SCREENSAVER_SIZE_MAX, DEVICE_SCREENSAVER_TYPE, SCREENSAVER_MESSAGES } from 'util/deviceScreensavers';
import { STORAGE_FILES_MAX, STORAGE_FILE_SIZE_MAX } from 'util/storageLimits';
import { FILE_COUNT_MESSAGE, FILE_SIZE_MESSAGE, FILE_TYPE_MESSAGE } from 'util/uploadLimits';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_STEP_FILES = 10;
const IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const PDF_MAX_SIZE = 100 * 1024 * 1024;

const MULTER_MESSAGES: Partial<Record<multer.ErrorCode, string>> = {
    LIMIT_FILE_SIZE: FILE_SIZE_MESSAGE,
    LIMIT_FILE_COUNT: FILE_COUNT_MESSAGE,
    LIMIT_UNEXPECTED_FILE: 'Unexpected file was uploaded.',
};

const toUploadError = (error: unknown): HttpError => {
    if (error instanceof multer.MulterError)
        return err(MULTER_MESSAGES[error.code] ?? 'File upload was rejected.', 413);
    if (error instanceof Error && typeof (error as HttpError).code === 'number') return error as HttpError;
    return err('Upload request is malformed.', 400);
};

const makeUpload = (field: string, types: string[], errorMsg: string, maxSize: number) => {
    const instance = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxSize },
        fileFilter: (req, file, cb) => {
            if (!types.includes(file.mimetype)) return cb(err(errorMsg, 415));
            cb(null, true);
        },
    });
    return (req: Request, res: Response, next: NextFunction) => {
        instance.single(field)(req, res, (error: unknown) => {
            if (!error) return next();
            next(toUploadError(error));
        });
    };
};

const removeTempFile = (file: Express.Multer.File | undefined) => {
    if (file?.path) fs.promises.rm(file.path, { force: true }).catch(() => undefined);
};

const makeDiskUpload = (field: string, types: string[], errorMsg: string, maxSize: number) => {
    const instance = multer({
        storage: multer.diskStorage({ destination: os.tmpdir() }),
        limits: { fileSize: maxSize },
        fileFilter: (req, file, cb) => {
            if (!types.includes(file.mimetype)) return cb(err(errorMsg, 415));
            cb(null, true);
        },
    });
    return (req: Request, res: Response, next: NextFunction) => {
        res.on('close', () => removeTempFile(req.file));
        instance.single(field)(req, res, (error: unknown) => {
            if (!error) return next();
            next(toUploadError(error));
        });
    };
};

const removeTempFiles = (files: Request['files']) => {
    if (Array.isArray(files)) files.forEach(removeTempFile);
};

const makeDiskMultiUpload = (field: string, maxCount: number, maxSize: number) => {
    const instance = multer({
        storage: multer.diskStorage({ destination: os.tmpdir() }),
        limits: { fileSize: maxSize, files: maxCount },
        defParamCharset: 'utf8',
    });
    return (req: Request, res: Response, next: NextFunction) => {
        res.on('close', () => removeTempFiles(req.files));
        instance.array(field, maxCount)(req, res, (error: unknown) => {
            if (!error) return next();
            next(toUploadError(error));
        });
    };
};

const makeMultiUpload = (field: string, maxCount: number, types: string[], errorMsg: string, maxSize: number) => {
    const instance = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxSize, files: maxCount },
        fileFilter: (req, file, cb) => {
            if (!types.includes(file.mimetype)) return cb(err(errorMsg, 415));
            cb(null, true);
        },
    });
    return (req: Request, res: Response, next: NextFunction) => {
        instance.array(field, maxCount)(req, res, (error: unknown) => {
            if (!error) return next();
            next(toUploadError(error));
        });
    };
};

const avatarUpload = makeUpload('file', ALLOWED_TYPES, FILE_TYPE_MESSAGE, IMAGE_MAX_SIZE);
const documentUpload = makeUpload('file', ['application/pdf'], FILE_TYPE_MESSAGE, PDF_MAX_SIZE);

export const screensaverUpload = makeDiskUpload(
    'file',
    [DEVICE_SCREENSAVER_TYPE],
    SCREENSAVER_MESSAGES.type,
    DEVICE_SCREENSAVER_SIZE_MAX,
);

export const storageUpload = makeDiskMultiUpload('files', STORAGE_FILES_MAX, STORAGE_FILE_SIZE_MAX);

const fieldsInstance = multer({ storage: multer.memoryStorage() });

export const fieldsOnly = (req: Request, res: Response, next: NextFunction) => {
    fieldsInstance.none()(req, res, (error: unknown) => {
        if (!error) return next();
        next(toUploadError(error));
    });
};

export const attachmentUpload = (req: Request, res: Response, next: NextFunction) => {
    const isAvatar = req.params.type === 'photo';
    (isAvatar ? avatarUpload : documentUpload)(req, res, next);
};

const chainlistPhotosUpload = makeMultiUpload(
    'files',
    MAX_STEP_FILES,
    ALLOWED_TYPES,
    FILE_TYPE_MESSAGE,
    IMAGE_MAX_SIZE,
);
const chainlistDocumentsUpload = makeMultiUpload(
    'files',
    MAX_STEP_FILES,
    ['application/pdf'],
    FILE_TYPE_MESSAGE,
    PDF_MAX_SIZE,
);

export const chainlistUpload = (req: Request, res: Response, next: NextFunction) => {
    const isDocument = req.params.type === 'document';
    (isDocument ? chainlistDocumentsUpload : chainlistPhotosUpload)(req, res, next);
};

export { MAX_STEP_FILES };
