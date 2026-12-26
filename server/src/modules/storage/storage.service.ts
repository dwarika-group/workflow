import { err } from 'util/errors.util';
import { readCachedItems } from 'util/cacheItems.util';
import { cacheAsideList, EMPTY_PAGE } from 'util/list.util';
import { searchKeywords } from 'util/search.util';
import { STORAGE_MESSAGES, storageLeftMessage } from 'util/storageLimits';
import { STORAGE_ITEM_KEY, STORAGE_LIST_KEY, STORAGE_SEARCH_KEY } from './storage.constants';
import {
    countActiveEmployees,
    createStorageFileRows,
    deleteStorageFileRow,
    leaveStorageFileRow,
    findOrderedStorageFileIds,
    findStorageFileAccess,
    findStorageFilesByIds,
    findStorageQuota,
    findSuspendedOwnerIds,
    sumStorageUsage,
    updateStorageFileRow,
    type StorageAccessRow,
} from './storage.model';
import { shapeReceivedStorageFile, shapeStorageFile, storageSummary } from './storage.view';
import {
    cacheStorageFiles,
    dropStorageFileCache,
    invalidateStorageLists,
    invalidateStorageSearches,
} from './storage.cache';
import { claimStorageUploads, queueStorageFileDeletions, saveStorageFiles } from './storage.storage';
import type {
    ListQuery,
    ModifyBody,
    ShapedReceivedStorageFile,
    ShapedStorageFile,
    StorageListResult,
    StorageSummary,
} from './storage.types';

const MISSING_FILE = 'File could not be found.';
const GONE_FILE = 'File no longer exists.';

export const readStorageSummary = async (employeeId: string): Promise<StorageSummary | null> => {
    const [quota, used] = await Promise.all([findStorageQuota(employeeId), sumStorageUsage(employeeId)]);
    return storageSummary(quota, used);
};

const withSuspension = async (items: ShapedStorageFile[]): Promise<ShapedReceivedStorageFile[]> => {
    const suspended = await findSuspendedOwnerIds([...new Set(items.map((item) => item.employee_id))]);
    return items.map((item) => shapeReceivedStorageFile(item, suspended.has(item.employee_id)));
};

const loadStorageFiles = async (
    tab: ListQuery['tab'],
    employeeId: string,
    page: number,
    order: ListQuery['order'],
    year: ListQuery['year'],
    terms?: readonly string[],
): Promise<StorageListResult> => {
    const { items, pagination } = await cacheAsideList({
        idsKey: terms
            ? STORAGE_SEARCH_KEY(tab, employeeId, year, order, terms)
            : STORAGE_LIST_KEY(tab, employeeId, year, order),
        itemKey: STORAGE_ITEM_KEY,
        page,
        rebuild: async () => ({ ids: await findOrderedStorageFileIds(tab, employeeId, order, year, terms), rows: [] }),
        fetchMissing: findStorageFilesByIds,
        shape: shapeStorageFile,
    });
    return { files: tab === 'received' ? await withSuspension(items) : items, pagination };
};

export const listStorageFiles = (
    employeeId: string,
    tab: ListQuery['tab'] = 'owned',
    page = 1,
    order: ListQuery['order'] = 'NEW',
    year?: ListQuery['year'],
) => loadStorageFiles(tab, employeeId, page, order, year);

export const searchStorageFiles = async (
    employeeId: string,
    q: string,
    tab: ListQuery['tab'] = 'owned',
    page = 1,
    order: ListQuery['order'] = 'NEW',
    year?: ListQuery['year'],
): Promise<StorageListResult> => {
    const terms = searchKeywords(q);
    return terms.length
        ? loadStorageFiles(tab, employeeId, page, order, year, terms)
        : { files: [], pagination: EMPTY_PAGE };
};

export const createStorageFiles = async (
    employeeId: string,
    files: Express.Multer.File[] | undefined,
): Promise<ShapedStorageFile[]> => {
    if (!files?.length) throw err(STORAGE_MESSAGES.missing, 422);
    const left = (await readStorageSummary(employeeId))?.left ?? 0;
    const incoming = files.reduce((sum, file) => sum + file.size, 0);
    if (incoming > left) throw err(storageLeftMessage(left), 409);
    const uploads = await saveStorageFiles(employeeId, files);
    const datas = uploads.map(({ data }) => data);
    const saved = await createStorageFileRows(employeeId, uploads);
    if (saved.status !== 'saved') {
        await queueStorageFileDeletions(employeeId, datas);
        if (saved.status === 'full') throw err(storageLeftMessage(saved.left), 409);
        throw err('Access denied for this action.', 403);
    }
    await claimStorageUploads(employeeId, datas);
    await Promise.all([cacheStorageFiles(saved.rows), invalidateStorageLists('owned', [employeeId])]);
    return saved.rows.map(shapeStorageFile);
};

const difference = (from: readonly string[], without: readonly string[]): string[] =>
    from.filter((id) => !without.includes(id));

export const modifyStorageFile = async (
    id: string,
    employeeId: string,
    body: ModifyBody,
): Promise<{ file: ShapedStorageFile; added: string[]; removed: string[]; kept: string[] }> => {
    const recipientIds = body.recipient_ids ? [...new Set(body.recipient_ids)] : undefined;
    if (recipientIds?.includes(employeeId))
        throw err('Cannot share file with yourself.', 422, {
            error: { recipient_ids: ['Cannot share file with yourself.'] },
        });
    if (recipientIds?.length && (await countActiveEmployees(recipientIds)) !== recipientIds.length)
        throw err('Recipient no longer exists.', 422, {
            error: { recipient_ids: ['Recipient no longer exists.'] },
        });
    const saved = await updateStorageFileRow(id, employeeId, {
        name: body.name,
        public: body.public,
        color: body.color,
        recipient_ids: recipientIds,
    });
    if (saved.status === 'missing') throw err(GONE_FILE, 404);
    if (saved.status === 'foreign') throw saved.isRecipient ? err('Only owner can modify.', 403) : err(GONE_FILE, 404);
    const added = difference(saved.after, saved.before);
    const removed = difference(saved.before, saved.after);
    const kept = saved.before.filter((recipientId) => saved.after.includes(recipientId));
    await Promise.all([
        cacheStorageFiles([saved.row]),
        invalidateStorageSearches('owned', [employeeId]),
        invalidateStorageSearches('received', [...saved.before, ...saved.after]),
        invalidateStorageLists('received', [...added, ...removed]),
    ]);
    return { file: shapeStorageFile(saved.row), added, removed, kept };
};

export type StorageRemoval =
    { kind: 'deleted'; id: string; recipient_ids: string[] } | { kind: 'left'; id: string; file: ShapedStorageFile };

const leaveStorageFile = async (id: string, employeeId: string): Promise<StorageRemoval | null> => {
    const left = await leaveStorageFileRow(id, employeeId);
    if (left.status === 'missing') return null;
    await Promise.all([
        cacheStorageFiles([left.row]),
        invalidateStorageSearches('owned', [left.row.employee_id]),
        invalidateStorageSearches('received', [employeeId]),
        invalidateStorageLists('received', [employeeId]),
    ]);
    return { kind: 'left', id, file: shapeStorageFile(left.row) };
};

export const removeStorageFile = async (id: string, employeeId: string): Promise<StorageRemoval | null> => {
    const removed = await deleteStorageFileRow(id, employeeId);
    if (removed.status === 'missing') return null;
    if (removed.status === 'foreign') return removed.isRecipient ? leaveStorageFile(id, employeeId) : null;
    await Promise.all([
        queueStorageFileDeletions(employeeId, [removed.data]),
        dropStorageFileCache(id),
        invalidateStorageLists('owned', [employeeId]),
        invalidateStorageLists('received', removed.recipient_ids),
    ]);
    return { kind: 'deleted', id, recipient_ids: removed.recipient_ids };
};

export const authorizeStorageFile = async (id: string, viewerId: string | null): Promise<StorageAccessRow> => {
    const file = await findStorageFileAccess(id, viewerId);
    if (!file || file.employee.deleted_at || !file.employee.permissions.length) throw err(MISSING_FILE, 404);
    if (file.employee_id !== viewerId && !file.recipients.length && !file.public) throw err(MISSING_FILE, 404);
    return file;
};

export const readStorageFile = async (
    file: StorageAccessRow,
    viewerId: string | null,
): Promise<ShapedStorageFile | ShapedReceivedStorageFile> => {
    const shaped = (await readCachedItems(STORAGE_ITEM_KEY, [file.id], findStorageFilesByIds, shapeStorageFile)).get(
        file.id,
    );
    if (!shaped) throw err(MISSING_FILE, 404);
    return file.employee_id === viewerId ? shaped : shapeReceivedStorageFile(shaped, false);
};
