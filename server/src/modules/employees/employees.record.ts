export interface RecordEntry {
    id?: string;
    name: string;
    number: string;
}

export type EmployeeFileType = 'photo' | 'document';

export const PHOTO_RECORD_NAMES = { avatar: 'Avatar', photo: 'Photo' } as const;

export const PHOTO_RECORD_SELECT = {
    where: { type: 'PHOTO' as const },
    select: { name: true, data: true, type: true },
    orderBy: { created_at: 'desc' as const },
};

type StoredRecord = { name: string | null; data: string | null; type: 'PHOTO' | 'DOCUMENT' };

const photoPath = (records: StoredRecord[] | null | undefined, name: string): string | null =>
    records?.find((record) => record.type === 'PHOTO' && record.name === name)?.data ?? null;

export const imageNames = (records: StoredRecord[] | null | undefined) => ({
    avatar: photoPath(records, PHOTO_RECORD_NAMES.avatar),
    photo: photoPath(records, PHOTO_RECORD_NAMES.photo),
});

export interface ShapedRecord {
    id: string;
    name: string;
    number: string;
    url: string | null;
}

export const documentRecords = <T extends StoredRecord & { id: string; number: string | null }>(
    records: T[] | null | undefined,
): ShapedRecord[] =>
    (records ?? [])
        .filter((record) => record.type === 'DOCUMENT')
        .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
        .map(({ id, name, number, data }) => ({ id, name: name ?? '', number: number ?? '', url: data }));
