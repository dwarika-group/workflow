import path from 'path';
import { execFile } from 'child_process';
import sharp from 'sharp';
import { err } from 'util/errors.util';
import { copyStoredFile, putStoredFile } from 'util/file.util';
import logger from 'util/logger.util';
import { enqueueFileDeletions } from 'util/fileDeletionQueue.util';
import type { StoredFile } from 'util/file.util';

type UploadedFile = Express.Multer.File;
type ChainlistCategory = 'forms' | 'steps';
type ChainlistFileType = 'photo' | 'document';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

const CHAINLIST_TYPE_FOLDER: Record<ChainlistFileType, string> = { photo: 'photos', document: 'documents' };
const CHAINLIST_CONTENT_TYPE: Record<ChainlistFileType, string> = { photo: 'image/webp', document: 'application/pdf' };

const chainlistFile = (
    projectId: string,
    category: ChainlistCategory,
    type: ChainlistFileType,
    filename: string,
): StoredFile => {
    const folder = `${projectId}/${category}/${CHAINLIST_TYPE_FOLDER[type]}`;
    return {
        key: `chainlists/${folder}/${filename}`,
        path: path.join(CHAINLISTS_DIR, folder, filename),
        contentType: CHAINLIST_CONTENT_TYPE[type],
    };
};

const processChainlistPhoto = (buffer: Buffer): Promise<Buffer> =>
    sharp(buffer)
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();

const compressPdf = (buffer: Buffer): Promise<Buffer> =>
    new Promise((resolve) => {
        const child = execFile(
            'gs',
            [
                '-sDEVICE=pdfwrite',
                '-dCompatibilityLevel=1.4',
                '-dPDFSETTINGS=/ebook',
                '-dNOPAUSE',
                '-dQUIET',
                '-dBATCH',
                '-sOutputFile=-',
                '-',
            ],
            { encoding: 'buffer', maxBuffer: 1024 * 1024 * 100 },
            (error, stdout) => {
                resolve(!error && stdout && stdout.length > 0 ? stdout : buffer);
            },
        );
        child.stdin!.on('error', () => {});
        child.stdin!.write(buffer);
        child.stdin!.end();
    });

export interface ChainlistFileResult {
    filename: string;
}

const generateChainlistFilename = (ext: string): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${ext}`;
};

const uploadChainlistFile = async (
    file: UploadedFile,
    projectId: string,
    category: ChainlistCategory,
    type: ChainlistFileType,
): Promise<ChainlistFileResult> => {
    const isDocument = type === 'document';
    const processed = isDocument ? await compressPdf(file.buffer) : await processChainlistPhoto(file.buffer);
    const filename = generateChainlistFilename(isDocument ? 'pdf' : 'webp');
    await putStoredFile(chainlistFile(projectId, category, type, filename), processed);
    return { filename };
};

export const uploadChainlistFiles = async (
    files: UploadedFile[],
    projectId: string,
    category: ChainlistCategory,
    type: ChainlistFileType,
): Promise<string[]> => {
    const uploads = await Promise.allSettled(files.map((file) => uploadChainlistFile(file, projectId, category, type)));
    const references = uploads.flatMap((upload) =>
        upload.status === 'fulfilled' ? [chainlistFileReference(type, upload.value.filename)] : [],
    );
    const failure = uploads.find((upload) => upload.status === 'rejected');
    if (failure) {
        await queueChainlistFileDeletions(projectId, category, references);
        throw failure.reason;
    }
    return references;
};

export const copyChainlistFile = async (
    projectId: string,
    category: ChainlistCategory,
    type: ChainlistFileType,
    sourceFilename: string,
    destination: ChainlistCategory = category,
): Promise<ChainlistFileResult> => {
    const filename = generateChainlistFilename(type === 'document' ? 'pdf' : 'webp');
    await copyStoredFile(
        resolveChainlistFile(projectId, category, type, sourceFilename),
        chainlistFile(projectId, destination, type, filename),
    );
    return { filename };
};

const CHAINLIST_FILENAME = { photo: /^\d{26}\.webp$/, document: /^\d{26}\.pdf$/ };

export const chainlistFileReference = (type: ChainlistFileType, filename: string): string =>
    `${CHAINLIST_TYPE_FOLDER[type]}/${filename}`;

export const normalizeChainlistFileReference = (type: ChainlistFileType, value: string): string | null => {
    const filename = chainlistFilenameOrNull(value);
    return filename && CHAINLIST_FILENAME[type].test(filename) ? chainlistFileReference(type, filename) : null;
};

export const resolveChainlistFile = (
    projectId: string,
    category: ChainlistCategory,
    type: ChainlistFileType,
    filename: string,
): StoredFile => {
    if (!/^[a-z0-9_-]+$/i.test(projectId) || !CHAINLIST_FILENAME[type].test(filename))
        throw err('File could not be found.', 404);
    return chainlistFile(projectId, category, type, filename);
};

export const parseChainlistFilename = (url: string): string => {
    const match = url.match(/([^/]+\.(?:webp|pdf))(?:\/show)?(?:[?#].*)?$/);
    if (!match) throw new Error('Provided file URL is invalid.');
    return match[1]!;
};

export const chainlistFileTypeFromUrl = (url: string): ChainlistFileType =>
    parseChainlistFilename(url).endsWith('.pdf') ? 'document' : 'photo';

export const chainlistFilenameOrNull = (url: string): string | null => {
    try {
        return parseChainlistFilename(url);
    } catch {
        return null;
    }
};

export const queueChainlistFileDeletions = (
    projectId: string,
    category: ChainlistCategory,
    urls: string[],
): Promise<void> =>
    enqueueFileDeletions(
        [...new Set(urls)].flatMap((url) => {
            const filename = chainlistFilenameOrNull(url);
            if (!filename || !/^\d{26}\.(webp|pdf)$/.test(filename)) {
                logger.warn(`[Storage] Could not queue an invalid Chainlists attachment reference.`);
                return [];
            }
            const type = filename.endsWith('.pdf') ? 'document' : 'photo';
            return [
                {
                    ...chainlistFile(projectId, category, type, filename),
                    ...(category === 'forms' && { formFilename: filename, projectId }),
                },
            ];
        }),
    );

export const copyChainlistFileByUrl = async (projectId: string, url: string): Promise<string> => {
    const sourceFilename = parseChainlistFilename(url);
    const type = chainlistFileTypeFromUrl(url);
    const { filename } = await copyChainlistFile(projectId, 'forms', type, sourceFilename);
    return chainlistFileReference(type, filename);
};

export const formAttachmentUrls = (formData: unknown): string[] =>
    ((formData as { type: string; data: string | string[] }[] | null) ?? [])
        .filter((f) => f.type === 'photos' || f.type === 'documents')
        .flatMap((f) => (Array.isArray(f.data) ? f.data : []));
