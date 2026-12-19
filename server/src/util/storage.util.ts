import { formRecordFiles, fromLocationText, toLocationText, type FormRecord } from 'util/formRecord.util';
import path from 'path';
import { execFile } from 'child_process';
import sharp from 'sharp';
import { err } from 'util/errors.util';
import { copyStoredFile, putStoredFile } from 'util/file.util';
import logger from 'util/logger.util';
import {
    claimUploadedFiles,
    enqueueFileDeletions,
    holdUploadedFiles,
    type FileDeletion,
} from 'util/fileDeletionQueue.util';
import type { StoredFile } from 'util/file.util';

type UploadedFile = Express.Multer.File;

export type ChainlistFileType = 'photo' | 'document';

export interface ChainlistFile {
    type: ChainlistFileType;
    name: string;
}

export interface ChainlistFolder {
    projectId: string;
    blueprintId: string;
    stepId?: string | null;
}

export type LocatedChainlistFile = ChainlistFolder & ChainlistFile;

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

const CHAINLIST_TYPE_FOLDER: Record<ChainlistFileType, string> = { photo: 'photos', document: 'documents' };
export const CHAINLIST_FOLDER_TYPE: Record<'photos' | 'documents', ChainlistFileType> = {
    photos: 'photo',
    documents: 'document',
};
const CHAINLIST_CONTENT_TYPE: Record<ChainlistFileType, string> = { photo: 'image/webp', document: 'application/pdf' };
const CHAINLIST_FILENAME: Record<ChainlistFileType, RegExp> = { photo: /^\d{26}\.webp$/, document: /^\d{26}\.pdf$/ };
const SAFE_ID = /^[a-z0-9_-]+$/i;

const folderSegments = ({ projectId, blueprintId, stepId }: ChainlistFolder): string[] =>
    stepId ? [projectId, blueprintId, stepId] : [projectId, blueprintId];

const isSafeFolder = (folder: ChainlistFolder): boolean =>
    folderSegments(folder).every((id) => typeof id === 'string' && SAFE_ID.test(id));

const chainlistFile = (folder: ChainlistFolder, type: ChainlistFileType, name: string): StoredFile => {
    const segments = [...folderSegments(folder), CHAINLIST_TYPE_FOLDER[type]];
    return {
        key: `chainlists/${segments.join('/')}/${name}`,
        path: path.join(CHAINLISTS_DIR, ...segments, name),
        contentType: CHAINLIST_CONTENT_TYPE[type],
    };
};

export const isChainlistFile = (value: unknown): value is ChainlistFile => {
    if (!value || typeof value !== 'object') return false;
    const { type, name } = value as Record<string, unknown>;
    return (type === 'photo' || type === 'document') && typeof name === 'string' && CHAINLIST_FILENAME[type].test(name);
};

export const resolveChainlistFile = (folder: ChainlistFolder, type: ChainlistFileType, name: string): StoredFile => {
    if (!isSafeFolder(folder) || !CHAINLIST_FILENAME[type]?.test(name)) throw err('File could not be found.', 404);
    return chainlistFile(folder, type, name);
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

const generateChainlistFilename = (type: ChainlistFileType): string => {
    const random = Math.floor(Math.random() * 10 ** 13)
        .toString()
        .padStart(13, '0');
    const millis = Date.now().toString();
    return `${random}${millis}.${type === 'document' ? 'pdf' : 'webp'}`;
};

const uploadChainlistFile = async (
    file: UploadedFile,
    folder: ChainlistFolder,
    type: ChainlistFileType,
): Promise<ChainlistFile> => {
    const isDocument = type === 'document';
    const processed = isDocument ? await compressPdf(file.buffer) : await processChainlistPhoto(file.buffer);
    const name = generateChainlistFilename(type);
    await holdChainlistUploads(locateChainlistFiles(folder, [{ type, name }]));
    await putStoredFile(resolveChainlistFile(folder, type, name), processed);
    return { type, name };
};

export const uploadChainlistFiles = async (
    files: UploadedFile[],
    folder: ChainlistFolder,
    type: ChainlistFileType,
): Promise<ChainlistFile[]> => {
    const uploads = await Promise.allSettled(files.map((file) => uploadChainlistFile(file, folder, type)));
    const uploaded = uploads.flatMap((upload) => (upload.status === 'fulfilled' ? [upload.value] : []));
    const failure = uploads.find((upload) => upload.status === 'rejected');
    if (failure) {
        await queueChainlistFileDeletions(locateChainlistFiles(folder, uploaded));
        throw failure.reason;
    }
    return uploaded;
};

export const copyChainlistFile = async (
    from: ChainlistFolder,
    to: ChainlistFolder,
    file: ChainlistFile,
    rename = false,
): Promise<ChainlistFile> => {
    const copy = { type: file.type, name: rename ? generateChainlistFilename(file.type) : file.name };
    const source = resolveChainlistFile(from, file.type, file.name);
    const destination = resolveChainlistFile(to, copy.type, copy.name);
    if (source.key !== destination.key) await copyStoredFile(source, destination);
    return copy;
};

const COPY_BATCH_SIZE = 25;

const isSameFolder = (a: ChainlistFolder, b: ChainlistFolder): boolean =>
    folderSegments(a).join('/') === folderSegments(b).join('/');

export const copyChainlistFiles = async (
    from: ChainlistFolder,
    to: ChainlistFolder,
    files: readonly ChainlistFile[],
    copied: LocatedChainlistFile[],
    rename = false,
): Promise<ChainlistFile[]> => {
    if (!rename && isSameFolder(from, to)) return files.map(({ type, name }) => ({ type, name }));
    const results: ChainlistFile[] = [];
    for (let start = 0; start < files.length; start += COPY_BATCH_SIZE) {
        const copies = await Promise.allSettled(
            files.slice(start, start + COPY_BATCH_SIZE).map((file) => copyChainlistFile(from, to, file, rename)),
        );
        for (const copy of copies) {
            if (copy.status !== 'fulfilled') continue;
            results.push(copy.value);
            copied.push(...locateChainlistFiles(to, [copy.value]));
        }
        const failure = copies.find((copy) => copy.status === 'rejected');
        if (failure) throw failure.reason;
    }
    return results;
};

export const locateChainlistFiles = (
    folder: ChainlistFolder,
    files: readonly ChainlistFile[],
): LocatedChainlistFile[] =>
    files.map((file) => ({
        projectId: folder.projectId,
        blueprintId: folder.blueprintId,
        stepId: folder.stepId ?? null,
        type: file.type,
        name: file.name,
    }));

const chainlistFileDeletions = (files: readonly LocatedChainlistFile[]): FileDeletion[] =>
    files.flatMap((file) => {
        if (!isSafeFolder(file) || !isChainlistFile(file)) {
            logger.warn(`[Storage] Could not queue an invalid Chainlists attachment reference.`);
            return [];
        }
        return [
            {
                ...chainlistFile(file, file.type, file.name),
                filename: file.name,
                projectId: file.projectId,
                blueprintId: file.blueprintId,
                stepId: file.stepId ?? null,
            },
        ];
    });

export const queueChainlistFileDeletions = (files: readonly LocatedChainlistFile[]): Promise<void> =>
    enqueueFileDeletions(chainlistFileDeletions(files));

export const holdChainlistUploads = (files: readonly LocatedChainlistFile[]): Promise<void> =>
    holdUploadedFiles(chainlistFileDeletions(files));

export const claimChainlistUploads = (files: readonly LocatedChainlistFile[]): Promise<boolean> => {
    const deletions = chainlistFileDeletions(files);
    if (deletions.length !== files.length) return Promise.resolve(false);
    return claimUploadedFiles(deletions.map(({ key }) => key));
};

export const queueChainlistStepFolderDeletions = (
    folders: readonly (ChainlistFolder & { stepId: string })[],
): Promise<void> =>
    enqueueFileDeletions(
        folders.flatMap((folder) => {
            if (!isSafeFolder(folder)) {
                logger.warn(`[Storage] Could not queue an invalid Chainlists folder.`);
                return [];
            }
            const segments = folderSegments(folder);
            return [
                {
                    key: `chainlists/${segments.join('/')}/`,
                    path: path.join(CHAINLISTS_DIR, ...segments),
                    prefix: true,
                },
            ];
        }),
    );

export const queueChainlistProjectDeletion = (projectId: string): Promise<void> => {
    if (!SAFE_ID.test(projectId)) {
        logger.warn(`[Storage] Could not queue an invalid Chainlists folder.`);
        return Promise.resolve();
    }
    return enqueueFileDeletions([
        { key: `chainlists/${projectId}/`, path: path.join(CHAINLISTS_DIR, projectId), prefix: true },
    ]);
};

const isFileField = (field: unknown): field is { type: 'photos' | 'documents'; data: unknown } =>
    !!field &&
    typeof field === 'object' &&
    ((field as { type?: unknown }).type === 'photos' || (field as { type?: unknown }).type === 'documents');

const fileList = (value: unknown): ChainlistFile[] =>
    (Array.isArray(value) ? value : []).filter(isChainlistFile).map(({ type, name }) => ({ type, name }));

export const formAttachmentFiles = (formData: unknown): ChainlistFile[] =>
    (Array.isArray(formData) ? formData : []).filter(isFileField).flatMap((field) => fileList(field.data));

export interface TaskLocation {
    type: 'location';
    lat: number;
    lng: number;
    city: string;
    area: string;
}

export type TaskAttachment = ChainlistFile | TaskLocation;

export type AttachmentRecordType = 'PHOTO' | 'DOCUMENT' | 'LOCATION';

export interface AttachmentRecord {
    data: string;
    type: AttachmentRecordType;
}

export const ATTACHMENT_RECORD_SELECT = {
    select: { data: true, type: true },
    orderBy: [{ created_at: 'asc' as const }, { id: 'asc' as const }],
};

export const toTaskAttachment = ({ data, type }: AttachmentRecord): TaskAttachment => {
    if (type !== 'LOCATION') return { type: type === 'PHOTO' ? 'photo' : 'document', name: data };
    const [coordinates = '', city = '', area = ''] = fromLocationText(data) ?? [];
    const [lat = Number.NaN, lng = Number.NaN] = coordinates.split(',').map((part) => Number(part.trim()));
    return { type: 'location', lat, lng, city, area };
};

export const toTaskAttachments = (records: readonly AttachmentRecord[] | null | undefined): TaskAttachment[] =>
    (records ?? []).map(toTaskAttachment);

export const toAttachmentRecord = (attachment: TaskAttachment): AttachmentRecord =>
    attachment.type === 'location'
        ? {
              type: 'LOCATION',
              data: toLocationText([
                  `${attachment.lat.toFixed(6)}, ${attachment.lng.toFixed(6)}`,
                  attachment.city ?? '',
                  attachment.area ?? '',
              ]),
          }
        : { type: attachment.type === 'photo' ? 'PHOTO' : 'DOCUMENT', data: attachment.name };

export const taskAttachmentFiles = (records: readonly AttachmentRecord[] | null | undefined): ChainlistFile[] =>
    toTaskAttachments(records).filter((attachment): attachment is ChainlistFile => attachment.type !== 'location');

export const taskStoredFiles = (task: {
    project_id: string;
    blueprint_id: string;
    step_id: string;
    attachments: readonly AttachmentRecord[];
    link?: { records: readonly FormRecord[] } | null;
}): LocatedChainlistFile[] =>
    locateChainlistFiles({ projectId: task.project_id, blueprintId: task.blueprint_id, stepId: task.step_id }, [
        ...taskAttachmentFiles(task.attachments),
        ...formRecordFiles(task.link?.records),
    ]);

export const rowStoredFiles = (row: {
    project_id: string;
    blueprint_id: string;
    records: readonly FormRecord[];
    tasks: {
        step_id: string;
        attachments: readonly AttachmentRecord[];
        link?: { records: readonly FormRecord[] } | null;
    }[];
}): LocatedChainlistFile[] => [
    ...locateChainlistFiles({ projectId: row.project_id, blueprintId: row.blueprint_id }, formRecordFiles(row.records)),
    ...row.tasks.flatMap((task) =>
        taskStoredFiles({ ...task, project_id: row.project_id, blueprint_id: row.blueprint_id }),
    ),
];
