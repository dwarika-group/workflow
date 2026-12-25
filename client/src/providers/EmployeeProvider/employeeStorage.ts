import { STORAGE_GB } from '@shared/storage-limits';
import { CLOUD_STORAGE_MAX } from 'config/env';
import type { Permission, StorageSummary } from 'providers/AuthProvider';

const storageGb = (bytes: number) => Number((bytes / STORAGE_GB).toFixed(1));

export const storageUsageLabel = ({ used, limit }: StorageSummary): string =>
    `${storageGb(used)}/${storageGb(limit)} GB`;

export const storageForPermissions = (
    storage: StorageSummary | undefined,
    permissions: Permission[] | undefined,
): StorageSummary | undefined => {
    if (!storage || !permissions) return storage;
    const amount = permissions.find(({ module }) => module === 'STORAGE')?.amount;
    if (amount === undefined) return undefined;
    const limit = Math.min(amount, CLOUD_STORAGE_MAX) * STORAGE_GB;
    return { ...storage, left: Math.max(limit - storage.used, 0), limit };
};

export const withStorageForPermissions = <T extends { storage?: StorageSummary; permissions?: Permission[] }>(
    employee: T,
): T => {
    const storage = storageForPermissions(employee.storage, employee.permissions);
    if (storage === employee.storage) return employee;
    if (!storage) {
        const { storage: _dropped, ...rest } = employee;
        return rest as T;
    }
    return { ...employee, storage };
};
