import type { CacheAsideListResult } from 'util/list.util';
import type { shapeSharedStorageFile, shapeStorageFile, storageSummary } from './storage.view';

export type { FileParam, ListQuery, SearchQuery, ShowQuery, ModifyBody } from './storage.validation';

export type ShapedStorageFile = ReturnType<typeof shapeStorageFile>;
export type ShapedSharedStorageFile = ReturnType<typeof shapeSharedStorageFile>;
export type StorageSummary = ReturnType<typeof storageSummary>;

export interface StorageListResult {
    files: (ShapedStorageFile | ShapedSharedStorageFile)[];
    pagination: CacheAsideListResult<ShapedStorageFile>['pagination'];
}
