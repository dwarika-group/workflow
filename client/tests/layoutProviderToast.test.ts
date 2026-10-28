import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

const LAYOUT_PROVIDER = join(__dirname, '../src/providers/LayoutProvider/LayoutProvider.tsx');

const toastScope = (source: string): string => {
    const start = source.indexOf('<ToastProvider>');
    const end = source.indexOf('</ToastProvider>');
    return start === -1 || end < start ? '' : source.slice(start, end);
};

describe('layout shell toast scope', () => {
    it('keeps the note drawer inside ToastProvider because it raises toasts', () => {
        expect(toastScope(readFileSync(LAYOUT_PROVIDER, 'utf8'))).toContain('<NoteDrawerLayout');
    });

    it('keeps the page content inside ToastProvider too', () => {
        expect(toastScope(readFileSync(LAYOUT_PROVIDER, 'utf8'))).toContain('{children}');
    });
});
