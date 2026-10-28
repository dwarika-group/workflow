import multer from 'multer';
import type { Request, Response, NextFunction } from 'express';
import type { HttpError } from 'util/errors.util';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
const MAX_STEP_FILES = 10;
const IMAGE_MAX_SIZE = 10 * 1024 * 1024;
const PDF_MAX_SIZE = 100 * 1024 * 1024;

const makeUpload = (field: string, types: string[], errorMsg: string, maxSize: number) => {
    const instance = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxSize },
        fileFilter: (req, file, cb) => {
            if (!types.includes(file.mimetype)) return cb(new Error(errorMsg));
            cb(null, true);
        },
    });
    return (req: Request, res: Response, next: NextFunction) => {
        instance.single(field)(req, res, (err: unknown) => {
            if (!err) return next();
            const isSizeError = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
            const isMulterError = err instanceof multer.MulterError;
            const e: HttpError = Object.assign(
                new Error(isSizeError ? 'Uploaded file is too large.' : (err as Error).message),
                { code: isMulterError ? 413 : 415 },
            );
            next(e);
        });
    };
};

const makeMultiUpload = (field: string, maxCount: number, types: string[], errorMsg: string, maxSize: number) => {
    const instance = multer({
        storage: multer.memoryStorage(),
        limits: { fileSize: maxSize, files: maxCount },
        fileFilter: (req, file, cb) => {
            if (!types.includes(file.mimetype)) return cb(new Error(errorMsg));
            cb(null, true);
        },
    });
    return (req: Request, res: Response, next: NextFunction) => {
        instance.array(field, maxCount)(req, res, (err: unknown) => {
            if (!err) return next();
            const isMulterError = err instanceof multer.MulterError;
            const message =
                err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE'
                    ? 'Uploaded file is too large.'
                    : err instanceof multer.MulterError && err.code === 'LIMIT_FILE_COUNT'
                      ? 'Too many files were uploaded.'
                      : (err as Error).message;
            const e: HttpError = Object.assign(new Error(message), { code: isMulterError ? 413 : 415 });
            next(e);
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
