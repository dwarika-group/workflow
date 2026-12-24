import { dropCachedPattern } from 'util/cacheBuild.util';
import { dropCachedItems, storeCachedItems } from 'util/cacheItems.util';
import {
    STORAGE_ITEM_KEY,
    STORAGE_LIST_PATTERN,
    STORAGE_SEARCH_PATTERN,
    STORAGE_SEARCHES_PATTERN,
} from './storage.constants';
import type { StorageFileRow } from './storage.model';
import { shapeStorageFile } from './storage.view';
import type { ListQuery } from './storage.validation';

type Tab = ListQuery['tab'];

export const cacheStorageFiles = (rows: StorageFileRow[]) => storeCachedItems(STORAGE_ITEM_KEY, rows, shapeStorageFile);

export const dropStorageFileCache = (id: string): Promise<void> => dropCachedItems(STORAGE_ITEM_KEY, [id]);

export const invalidateStorageSearches = (tab: Tab, employeeIds: readonly string[]): Promise<void> =>
    Promise.all([...new Set(employeeIds)].map((id) => dropCachedPattern(STORAGE_SEARCH_PATTERN(tab, id)))).then(
        () => undefined,
    );

export const invalidateStorageLists = (tab: Tab, employeeIds: readonly string[]): Promise<void> =>
    Promise.all([...new Set(employeeIds)].map((id) => dropCachedPattern(STORAGE_LIST_PATTERN(tab, id)))).then(() =>
        invalidateStorageSearches(tab, employeeIds),
    );

export const invalidateAllStorageSearches = (): Promise<void> => dropCachedPattern(STORAGE_SEARCHES_PATTERN);
