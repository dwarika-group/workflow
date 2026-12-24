import type { CacheAsideListResult } from 'util/list.util';
import type { shapeReceivedStorageFile, shapeStorageFile, storageSummary } from './storage.view';

export type { FileParam, ListQuery, SearchQuery, ShowQuery, ModifyBody } from './storage.validation';

export type ShapedStorageFile = ReturnType<typeof shapeStorageFile>;
export type ShapedReceivedStorageFile = ReturnType<typeof shapeReceivedStorageFile>;
export type StorageSummary = NonNullable<ReturnType<typeof storageSummary>>;

export interface StorageListResult {
    files: (ShapedStorageFile | ShapedReceivedStorageFile)[];
    pagination: CacheAsideListResult<ShapedStorageFile>['pagination'];
}
