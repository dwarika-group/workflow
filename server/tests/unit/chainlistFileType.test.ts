import { describe, it, expect } from 'vitest';
import { chainlistFileTypeFromUrl } from 'util/storage.util';

describe('chainlistFileTypeFromUrl', () => {
    it('detects document type for a PDF URL with a trailing /show segment', () => {
        const url = '/api/v1/chainlists/projects/x/blueprints/y/form/uploads/document/abc123.pdf/show';
        expect(chainlistFileTypeFromUrl(url)).toBe('document');
    });

    it('detects photo type for a webp URL with a trailing /show segment', () => {
        const url = '/api/v1/chainlists/projects/x/blueprints/y/form/uploads/photo/abc123.webp/show';
        expect(chainlistFileTypeFromUrl(url)).toBe('photo');
    });

    it('detects document type for a task attachment PDF URL', () => {
        const url = '/api/v1/chainlists/projects/x/tasks/y/uploads/document/abc123.pdf/show';
        expect(chainlistFileTypeFromUrl(url)).toBe('document');
    });
});
