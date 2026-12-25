import { expect, it } from 'vitest';
import { STORAGE_GB } from '../../server/src/util/storageLimits';
import { storageUsageLabel } from 'providers/EmployeeProvider/employeeStorage';

it('shows used out of the size in GB with one decimal', () => {
    expect(storageUsageLabel({ used: 0.7 * STORAGE_GB, left: 1.3 * STORAGE_GB, limit: 2 * STORAGE_GB })).toBe(
        '0.7/2 GB',
    );
    expect(storageUsageLabel({ used: 0, left: 5 * STORAGE_GB, limit: 5 * STORAGE_GB })).toBe('0/5 GB');
});
