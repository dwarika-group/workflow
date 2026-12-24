import { describe, expect, it } from 'vitest';
import { STORAGE_GB } from '../../server/src/util/storageLimits';
import { storageForPermissions, withStorageForPermissions } from 'providers/EmployeeProvider/employeeStorage';

const storage = { used: STORAGE_GB / 2, left: STORAGE_GB * 1.5, limit: STORAGE_GB * 2, total: STORAGE_GB * 5 };

describe('employee storage limit', () => {
    it('follows the Storage permission size and keeps the used space', () => {
        expect(storageForPermissions(storage, [{ module: 'STORAGE', type: 'WRITE', amount: 3 }])).toEqual({
            ...storage,
            limit: STORAGE_GB * 3,
            left: STORAGE_GB * 2.5,
        });
        expect(storageForPermissions(storage, [{ module: 'STORAGE', type: 'WRITE', amount: 9 }])?.limit).toBe(
            STORAGE_GB * 5,
        );
    });

    it('drops the storage block when the Storage permission is removed', () => {
        const employee = { id: 'a', storage, permissions: [{ module: 'CHECKLISTS' as const, type: 'READ' as const }] };
        expect(withStorageForPermissions(employee)).not.toHaveProperty('storage');
        expect(storageForPermissions(undefined, [{ module: 'STORAGE', type: 'WRITE', amount: 1 }])).toBeUndefined();
    });
});
