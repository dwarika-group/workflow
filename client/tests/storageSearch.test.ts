import { expect, it } from 'vitest';
import { matchesStorageFile, orderStorageFiles } from 'features/storage/layout/Main/StorageLayout.model';
import type { SharedStorageFileData, StorageFileData } from 'features/storage/series/Main/StorageItem.types';
import type { Employee } from 'providers/EmployeeProvider';
import { searchKeywords } from 'utils/searchKeywords';

const people = new Map<string, Employee>([
    ['owner', { id: 'owner', name: 'John Doe', designation: 'Manager', department: 'Finance' } as Employee],
    [
        'recipient',
        { id: 'recipient', name: 'Jane Roe', designation: 'Supervisor', department: 'Night Operations' } as Employee,
    ],
]);

const home: StorageFileData = {
    id: 'home',
    employee_id: 'owner',
    name: 'Quarterly report.pdf',
    size: 2048,
    mime: 'application/pdf',
    public: false,
    shared_ids: ['recipient'],
    created_at: '2025-02-03T12:00:00Z',
    updated_at: '2025-02-03T12:00:00Z',
};

const shared: SharedStorageFileData = {
    id: 'shared',
    employee_id: 'owner',
    name: 'Holiday photo.jpg',
    size: 4096,
    mime: 'image/jpeg',
    created_at: '2026-08-08T12:00:00Z',
    updated_at: '2026-08-08T12:00:00Z',
    suspended: false,
};

const matches = (item: StorageFileData | SharedStorageFileData, query: string) =>
    matchesStorageFile(item, searchKeywords(query), (id) => people.get(id));

it('matches Home files by name, mime, date words, recipients and status labels', () => {
    expect(matches(home, '"quarterly report"')).toBe(true);
    expect(matches(home, 'application/pdf')).toBe(true);
    expect(matches(home, 'Monday February 2025')).toBe(true);
    expect(matches(home, '"night operations"')).toBe(true);
    expect(matches(home, 'roe')).toBe(true);
    expect(matches(home, 'shared')).toBe(true);
    expect(matches(home, 'private')).toBe(false);
    expect(matches({ ...home, shared_ids: [] }, 'private')).toBe(true);
    expect(matches({ ...home, shared_ids: [], public: true }, 'shared')).toBe(true);
    expect(matches(home, 'finance')).toBe(false);
    expect(matches(home, '"report quarterly"')).toBe(false);
});

it('matches Shared files by owner and the shared label', () => {
    expect(matches(shared, 'john finance')).toBe(true);
    expect(matches(shared, 'shared')).toBe(true);
    expect(matches(shared, 'image')).toBe(true);
    expect(matches(shared, 'private')).toBe(false);
    expect(matches(shared, 'supervisor')).toBe(false);
});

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
