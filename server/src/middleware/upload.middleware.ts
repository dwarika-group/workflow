import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import { err } from 'util/errors.util';
import type { HttpError } from 'util/errors.util';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_STEP_FILES = 10;
const IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const PDF_MAX_SIZE = 100 * 1024 * 1024;

const MULTER_MESSAGES: Partial<Record<multer.ErrorCode, string>> = {
    LIMIT_FILE_SIZE: 'Uploaded file is too large.',
    LIMIT_FILE_COUNT: 'Too many files were uploaded.',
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

const avatarUpload = makeUpload('file', ALLOWED_TYPES, 'This image format is unsupported.', IMAGE_MAX_SIZE);
const documentUpload = makeUpload('file', ['application/pdf'], 'Only PDF files are allowed.', PDF_MAX_SIZE);

export const attachmentUpload = (req: Request, res: Response, next: NextFunction) => {
    const isAvatar = req.params.type === 'avatar';
    (isAvatar ? avatarUpload : documentUpload)(req, res, next);
};

const chainlistPhotosUpload = makeMultiUpload(
    'files',
    MAX_STEP_FILES,
    ALLOWED_TYPES,
    'This image format is unsupported.',
    IMAGE_MAX_SIZE,
);
const chainlistDocumentsUpload = makeMultiUpload(
    'files',
    MAX_STEP_FILES,
    ['application/pdf'],
    'Only PDF files are allowed.',
    PDF_MAX_SIZE,
);

export const chainlistUpload = (req: Request, res: Response, next: NextFunction) => {
    const isDocument = req.params.type === 'document';
    (isDocument ? chainlistDocumentsUpload : chainlistPhotosUpload)(req, res, next);
};

export { MAX_STEP_FILES };
