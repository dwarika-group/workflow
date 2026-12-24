import { expect, it } from 'vitest';
import { orderStorageFiles } from 'features/storage/layout/Main/StorageLayout.model';
import type { StorageFileData } from 'features/storage/series/Main/StorageItem.types';

const home: StorageFileData = {
    id: 'home',
    employee_id: 'owner',
    name: 'Quarterly report.pdf',
    size: 2048,
    mime: 'application/pdf',
    public: false,
    recipient_ids: ['recipient'],
    created_at: '2025-02-03T12:00:00Z',
    updated_at: '2025-02-03T12:00:00Z',
};

it('orders files by creation date with an id tie-break and no duplicates', () => {
    const twin = { ...home, id: 'twin' };
    const older = { ...home, id: 'older', created_at: '2024-11-11T12:00:00Z' };
    expect(orderStorageFiles([home, older, twin, home], { order: 'OLD' }).map(({ id }) => id)).toEqual([
        'older',
        'home',
        'twin',
    ]);
    expect(orderStorageFiles([home, older, twin], { order: 'NEW' }).map(({ id }) => id)).toEqual([
        'twin',
        'home',
        'older',
    ]);
});
