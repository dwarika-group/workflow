import type { Prisma } from '@prisma/client';
import type { ChainlistFile } from 'util/storage.util';

export type FormRecordType = 'OPTION' | 'NUMBER' | 'TEXT' | 'PHOTO' | 'DOCUMENT' | 'LOCATION' | 'DURATION' | 'SERIAL';

export interface FormRecord {
    name: string;
    data: string;
    type: FormRecordType;
}

export interface StoredFormRecord extends FormRecord {
    id: string;
}

export type FormFieldData = string | string[] | ChainlistFile[];

export interface FormDataField {
    type: string;
    label: string;
    data: FormFieldData;
}

export type FormRecordOwner = { row_id: string } | { link_id: string };

export const FORM_RECORD_SELECT = {
    select: { id: true, name: true, data: true, type: true },
    orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
} satisfies Prisma.ChainlistFormRecordFindManyArgs;

const RECORD_TYPES: Record<string, FormRecordType> = {
    options: 'OPTION',
    number: 'NUMBER',
    text: 'TEXT',
    photos: 'PHOTO',
    documents: 'DOCUMENT',
    location: 'LOCATION',
    duration: 'DURATION',
    serial: 'SERIAL',
};

const FIELD_TYPES = Object.fromEntries(
    Object.entries(RECORD_TYPES).map(([field, record]) => [record, field]),
) as Record<FormRecordType, string>;

const FILE_TYPES: Partial<Record<FormRecordType, ChainlistFile['type']>> = { PHOTO: 'photo', DOCUMENT: 'document' };

const isFileRecordType = (type: FormRecordType) => type in FILE_TYPES;

export const toLocationText = (parts: readonly string[]): string => JSON.stringify(parts);

export const fromLocationText = (text: string): string[] | null => {
    if (!text.startsWith('[')) return null;
    try {
        const parts: unknown = JSON.parse(text);
        return Array.isArray(parts) ? parts.map((part) => String(part ?? '')) : null;
    } catch {
        return null;
    }
};

const isFile = (value: unknown): value is ChainlistFile =>
    typeof value === 'object' &&
    value !== null &&
    ((value as ChainlistFile).type === 'photo' || (value as ChainlistFile).type === 'document') &&
    typeof (value as ChainlistFile).name === 'string';

export const toFormRecords = (formData: unknown): FormRecord[] =>
    (Array.isArray(formData) ? formData : []).flatMap((field): FormRecord[] => {
        if (typeof field !== 'object' || field === null) return [];
        const { label, type: fieldType, data } = field as { label?: unknown; type?: unknown; data?: unknown };
        const type = typeof fieldType === 'string' ? RECORD_TYPES[fieldType] : undefined;
        if (typeof label !== 'string' || !type) return [];
        if (isFileRecordType(type)) {
            return (Array.isArray(data) ? data : [])
                .filter(isFile)
                .map((file) => ({ name: label, data: file.name, type }));
        }
        if (Array.isArray(data)) {
            return [{ name: label, data: toLocationText(data.map((part) => String(part ?? ''))), type }];
        }
        return [{ name: label, data: data === null || data === undefined ? '' : String(data), type }];
    });

export const toFormData = (records: readonly FormRecord[] | null | undefined): FormDataField[] => {
    const fields = new Map<string, FormDataField>();
    for (const { name, data, type } of records ?? []) {
        const key = `${type}\u0000${name}`;
        const fileType = FILE_TYPES[type];
        if (fileType) {
            const field = fields.get(key) ?? { type: FIELD_TYPES[type], label: name, data: [] as ChainlistFile[] };
            (field.data as ChainlistFile[]).push({ type: fileType, name: data });
            fields.set(key, field);
            continue;
        }
        if (fields.has(key)) continue;
        fields.set(key, {
            type: FIELD_TYPES[type],
            label: name,
            data: (type === 'LOCATION' && fromLocationText(data)) || data,
        });
    }
    return [...fields.values()];
};

export const formRecordFiles = (records: readonly FormRecord[] | null | undefined): ChainlistFile[] =>
    (records ?? []).flatMap(({ data, type }) => {
        const fileType = FILE_TYPES[type];
        return fileType ? [{ type: fileType, name: data }] : [];
    });

const stamped = (records: readonly FormRecord[], start = Date.now()) =>
    records.map((record, index) => ({ ...record, created_at: new Date(start + index) }));

export const formRecordCreates = (formData: unknown) => ({ create: stamped(toFormRecords(formData)) });

const recordKey = ({ name, data, type }: FormRecord) =>
    isFileRecordType(type) ? `${type}\u0000${name}\u0000${data}` : `${type}\u0000${name}`;

export const writeFormRecords = async (
    tx: Prisma.TransactionClient,
    owner: FormRecordOwner,
    current: readonly StoredFormRecord[],
    formData: unknown,
): Promise<void> => {
    const next = toFormRecords(formData);
    const currentByKey = new Map(current.map((record) => [recordKey(record), record]));
    const nextKeys = new Set(next.map(recordKey));
    const removed = current.filter((record) => !nextKeys.has(recordKey(record))).map(({ id }) => id);
    const added: FormRecord[] = [];
    for (const record of next) {
        const existing = currentByKey.get(recordKey(record));
        if (!existing) added.push(record);
        else if (existing.data !== record.data) {
            await tx.chainlistFormRecord.update({ where: { id: existing.id }, data: { data: record.data } });
        }
    }
    if (removed.length > 0) await tx.chainlistFormRecord.deleteMany({ where: { id: { in: removed } } });
    if (added.length > 0) {
        await tx.chainlistFormRecord.createMany({ data: stamped(added).map((record) => ({ ...owner, ...record })) });
    }
};

export const toFormDataJson = (records: readonly FormRecord[] | null | undefined): Prisma.JsonValue =>
    toFormData(records) as unknown as Prisma.JsonValue;
