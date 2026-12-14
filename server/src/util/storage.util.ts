import path from 'path';
import { execFile } from 'child_process';
import sharp from 'sharp';
import { err } from 'util/errors.util';
import { copyStoredFile, putStoredFile } from 'util/file.util';
import logger from 'util/logger.util';
import { enqueueFileDeletions } from 'util/fileDeletionQueue.util';
import type { StoredFile } from 'util/file.util';

type UploadedFile = Express.Multer.File;
type ChainlistFileType = 'photo' | 'document';
type ChainlistCategory = 'form' | 'task';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

const CHAINLIST_TYPE_FOLDER: Record<ChainlistFileType, string> = { photo: 'photos', document: 'documents' };
const CHAINLIST_CATEGORY_FOLDER: Record<ChainlistCategory, string> = { form: 'forms', task: 'tasks' };
const CHAINLIST_CONTENT_TYPE: Record<ChainlistFileType, string> = { photo: 'image/webp', document: 'application/pdf' };

const chainlistFile = (category: ChainlistCategory, type: ChainlistFileType, filename: string): StoredFile => {
    const folder = `${CHAINLIST_CATEGORY_FOLDER[category]}/${CHAINLIST_TYPE_FOLDER[type]}`;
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

export const uploadChainlistFile = async (
    file: UploadedFile,
    category: ChainlistCategory,
    type: ChainlistFileType,
): Promise<ChainlistFileResult> => {
    const isDocument = type === 'document';
    const processed = isDocument ? await compressPdf(file.buffer) : await processChainlistPhoto(file.buffer);
    const filename = generateChainlistFilename(isDocument ? 'pdf' : 'webp');
    await putStoredFile(chainlistFile(category, type, filename), processed);
    return { filename };
};

export const copyChainlistFile = async (
    category: ChainlistCategory,
    type: ChainlistFileType,
    sourceFilename: string,
    destination: ChainlistCategory = category,
): Promise<ChainlistFileResult> => {
    const filename = generateChainlistFilename(type === 'document' ? 'pdf' : 'webp');
    await copyStoredFile(chainlistFile(category, type, sourceFilename), chainlistFile(destination, type, filename));
    return { filename };
};

export const buildFormAttachmentShowUrl = (
    projectId: string,
    blueprintId: string,
    type: ChainlistFileType,
    filename: string,
): string => `/api/v1/chainlists/projects/${projectId}/blueprints/${blueprintId}/form/uploads/${type}/${filename}/show`;

const CHAINLIST_FILENAME = /^\d{26}\.(webp|pdf)$/;

export const resolveChainlistFile = (
    category: ChainlistCategory,
    type: ChainlistFileType,
    filename: string,
): StoredFile => {
    if (!CHAINLIST_FILENAME.test(filename)) throw err('File could not be found.', 404);
    return chainlistFile(category, type, filename);
};

export const parseChainlistFilename = (url: string): string => {
    const match = url.match(/([^/]+\.(?:webp|pdf))(?:\/show)?(?:\?.*)?$/);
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

export const queueChainlistFileDeletions = (category: ChainlistCategory, urls: string[]): Promise<void> =>
    enqueueFileDeletions(
        [...new Set(urls)].flatMap((url) => {
            const filename = chainlistFilenameOrNull(url);
            if (!filename) {
                logger.warn(`[Storage] Could not queue an invalid ${category} attachment URL.`);
                return [];
            }
            const type = filename.endsWith('.pdf') ? 'document' : 'photo';
            return [
                { ...chainlistFile(category, type, filename), ...(category === 'form' && { formFilename: filename }) },
            ];
        }),
    );

export const copyChainlistFileByUrl = async (category: ChainlistCategory, url: string): Promise<string> => {
    const sourceFilename = parseChainlistFilename(url);
    const { filename } = await copyChainlistFile(category, chainlistFileTypeFromUrl(url), sourceFilename);
    return url.replace(sourceFilename, filename);
};

export const formAttachmentUrls = (formData: unknown): string[] =>
    ((formData as { type: string; data: string | string[] }[] | null) ?? [])
        .filter((f) => f.type === 'photos' || f.type === 'documents')
        .flatMap((f) => (Array.isArray(f.data) ? f.data : []));
