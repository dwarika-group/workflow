import { describe, it, expect } from 'vitest';
import { resolveChainlistFile } from 'util/storage.util';
import { resolveAttachmentFile, resolveEmployeeRecordFile } from 'modules/employees/employees.storage';

const TRAVERSALS = [
    '../../../../.env',
    '..%2f..%2f..%2f.env',
    '../../.env',
    'subdir/../../.env',
    '/etc/passwd',
    '.env',
    'abc.webp/../../../.env',
];

describe('attachment path resolution', () => {
    it('rejects traversal attempts for chainlist files', () => {
        for (const filename of TRAVERSALS) {
            expect(() => resolveChainlistFile('project1', 'steps', 'photo', filename)).toThrow();
            expect(() => resolveChainlistFile('project1', 'forms', 'document', filename)).toThrow();
        }
    });

    it('rejects traversal attempts for employee files', () => {
        for (const filename of TRAVERSALS) {
            expect(() => resolveAttachmentFile('emp1', 'avatar', filename)).toThrow();
            expect(() => resolveEmployeeRecordFile('emp1', filename)).toThrow();
        }
    });

    it('still resolves legitimate generated filenames', () => {
        const photo = `${'0'.repeat(13)}${Date.now()}.webp`;
        const doc = `${'0'.repeat(13)}${Date.now()}.pdf`;

        expect(resolveChainlistFile('project1', 'steps', 'photo', photo).key).toBe(
            `chainlists/project1/steps/photos/${photo}`,
        );
        expect(resolveChainlistFile('project1', 'forms', 'document', doc).key).toBe(
            `chainlists/project1/forms/documents/${doc}`,
        );
        expect(() => resolveChainlistFile('..', 'steps', 'photo', photo)).toThrow();
        expect(resolveAttachmentFile('emp1', 'avatar', photo).path).toContain(`emp1/avatar/${photo}`);
        expect(resolveEmployeeRecordFile('emp1', doc).path).toContain(`emp1/documents/${doc}`);
    });
});
