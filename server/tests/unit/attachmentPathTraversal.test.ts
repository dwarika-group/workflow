import { describe, it, expect } from 'vitest';
import { resolveChainlistFile } from 'util/storage.util';
import { resolveEmployeeFile } from 'modules/employees/employees.storage';
import { resolveStorageFile } from 'modules/storage/storage.storage';

const TRAVERSALS = [
    '../../../../.env',
    '..%2f..%2f..%2f.env',
    '../../.env',
    'subdir/../../.env',
    '/etc/passwd',
    '.env',
    'abc.webp/../../../.env',
];

const FORM = { projectId: 'project1', blueprintId: 'blueprint1' };
const STEP = { ...FORM, stepId: 'step1' };
const UNSAFE_IDS = ['..', '../..', 'a/b', 'a\\b', '.', '', 'blueprint1/../../x', '%2e%2e'];

describe('attachment path resolution', () => {
    it('rejects traversal attempts for chainlist files', () => {
        for (const filename of TRAVERSALS) {
            expect(() => resolveChainlistFile(STEP, 'photo', filename)).toThrow();
            expect(() => resolveChainlistFile(FORM, 'document', filename)).toThrow();
        }
    });

    it('rejects traversal attempts for employee files', () => {
        for (const filename of TRAVERSALS) {
            expect(() => resolveEmployeeFile('emp1', 'avatar', filename)).toThrow();
            expect(() => resolveEmployeeFile('emp1', 'documents', filename)).toThrow();
        }
    });

    it('still resolves legitimate generated filenames', () => {
        const photo = `${'0'.repeat(13)}${Date.now()}.webp`;
        const doc = `${'0'.repeat(13)}${Date.now()}.pdf`;

        expect(resolveChainlistFile(STEP, 'photo', photo).key).toBe(
            `chainlists/project1/blueprint1/step1/photos/${photo}`,
        );
        expect(resolveChainlistFile(FORM, 'document', doc).key).toBe(`chainlists/project1/blueprint1/documents/${doc}`);
        expect(resolveChainlistFile(FORM, 'document', doc).path).toContain(
            `chainlists/project1/blueprint1/documents/${doc}`,
        );
        expect(() => resolveChainlistFile(FORM, 'photo', doc)).toThrow();
        expect(() => resolveChainlistFile({ ...STEP, projectId: '..' }, 'photo', photo)).toThrow();
        expect(resolveEmployeeFile('emp1', 'avatar', photo).path).toContain(`emp1/avatar/${photo}`);
        expect(resolveEmployeeFile('emp1', 'documents', doc).path).toContain(`emp1/documents/${doc}`);
    });

    it('rejects traversal attempts in blueprint and step ids', () => {
        const photo = `${'0'.repeat(13)}${Date.now()}.webp`;
        for (const id of UNSAFE_IDS) {
            expect(() => resolveChainlistFile({ ...FORM, blueprintId: id }, 'photo', photo)).toThrow();
            expect(() => resolveChainlistFile({ ...STEP, blueprintId: id }, 'photo', photo)).toThrow();
            if (id) expect(() => resolveChainlistFile({ ...STEP, stepId: id }, 'photo', photo)).toThrow();
        }
    });

    it('rejects traversal attempts and unknown names for cloud storage files', () => {
        const name = `${'0'.repeat(13)}${Date.now()}.pdf`;
        const missing = expect.objectContaining({ message: 'File could not be found.', code: 404 });
        for (const filename of [...TRAVERSALS, 'report.pdf', `${name}.`, `${'0'.repeat(25)}.pdf`]) {
            expect(() => resolveStorageFile('emp1', filename, 'application/pdf')).toThrow(missing);
        }
        for (const id of UNSAFE_IDS) {
            expect(() => resolveStorageFile(id, name, 'application/pdf')).toThrow(missing);
        }
        expect(resolveStorageFile('emp1', name, 'application/pdf').key).toBe(`storage/emp1/${name}`);
        expect(resolveStorageFile('emp1', name, 'application/pdf').path).toContain(`storage/emp1/${name}`);
    });
});
