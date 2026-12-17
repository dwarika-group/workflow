import { describe, expect, it } from 'vitest';
import { fromLocationText, toFormData, toFormRecords, toLocationText } from 'util/formRecord.util';
import { toAttachmentRecord, toTaskAttachment } from 'util/storage.util';

const formData = [
    { type: 'text', label: 'Customer', data: 'Rahul "RT" Traders' },
    { type: 'number', label: 'Quantity', data: '40' },
    { type: 'options', label: 'Priority', data: 'Urgent' },
    {
        type: 'photos',
        label: 'Photos',
        data: [
            { type: 'photo', name: '10000000000000000000000001.webp' },
            { type: 'photo', name: '10000000000000000000000003.webp' },
        ],
    },
    { type: 'documents', label: 'Invoice', data: [{ type: 'document', name: '10000000000000000000000002.pdf' }] },
    { type: 'location', label: 'Site', data: ['22.570000, 88.360000', 'Kolkata', 'Salt Lake, Sector V'] },
    { type: 'duration', label: 'Time', data: '90' },
    { type: 'serial', label: 'Serial Number', data: '1024' },
    { type: 'text', label: 'Note', data: '' },
];

describe('form records', () => {
    it('stores one record per value and per file, with location as json text', () => {
        expect(toFormRecords(formData)).toEqual([
            { name: 'Customer', data: 'Rahul "RT" Traders', type: 'TEXT' },
            { name: 'Quantity', data: '40', type: 'NUMBER' },
            { name: 'Priority', data: 'Urgent', type: 'OPTION' },
            { name: 'Photos', data: '10000000000000000000000001.webp', type: 'PHOTO' },
            { name: 'Photos', data: '10000000000000000000000003.webp', type: 'PHOTO' },
            { name: 'Invoice', data: '10000000000000000000000002.pdf', type: 'DOCUMENT' },
            {
                name: 'Site',
                data: '["22.570000, 88.360000","Kolkata","Salt Lake, Sector V"]',
                type: 'LOCATION',
            },
            { name: 'Time', data: '90', type: 'DURATION' },
            { name: 'Serial Number', data: '1024', type: 'SERIAL' },
            { name: 'Note', data: '', type: 'TEXT' },
        ]);
    });

    it('reads the records back into the same form data', () => {
        expect(toFormData(toFormRecords(formData))).toEqual(formData);
    });

    it('groups files under their field even when added after other fields', () => {
        const records = toFormRecords(formData);
        const later = { name: 'Photos', data: '10000000000000000000000009.webp', type: 'PHOTO' as const };
        expect(toFormData([...records, later])[3]).toEqual({
            type: 'photos',
            label: 'Photos',
            data: [
                { type: 'photo', name: '10000000000000000000000001.webp' },
                { type: 'photo', name: '10000000000000000000000003.webp' },
                { type: 'photo', name: '10000000000000000000000009.webp' },
            ],
        });
    });

    it('leaves out empty file fields and entries that are not files', () => {
        expect(
            toFormRecords([
                { type: 'photos', label: 'Photos', data: [] },
                { type: 'documents', label: 'Files', data: ['blob:http://localhost/unknown'] },
                { type: 'unknown', label: 'Other', data: 'x' },
            ]),
        ).toEqual([]);
    });

    it('reads location json text back and leaves other text alone', () => {
        const parts = ['', 'Kolkata', 'Line "A", B'];
        expect(fromLocationText(toLocationText(parts))).toEqual(parts);
        expect(fromLocationText('Kolkata')).toBeNull();
        expect(fromLocationText('[broken')).toBeNull();
    });

    it('stores a step location in the same structure as a form location', () => {
        const place = { type: 'location' as const, lat: -33.8688, lng: 151.2093, city: 'Sydney', area: 'The Rocks' };
        const record = toAttachmentRecord(place);
        expect(record).toEqual({ type: 'LOCATION', data: '["-33.868800, 151.209300","Sydney","The Rocks"]' });
        expect(toTaskAttachment(record)).toEqual(place);
    });
});
