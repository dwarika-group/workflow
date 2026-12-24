import { describe, it, expect } from 'vitest';
import {
    codeLanguageOf,
    downloadFilename,
    previewErrorText,
    previewKindOf,
} from 'providers/PreviewProvider/previewKinds';
import {
    fillsPreviewWidth,
    pageCounterText,
    previewMenuItems,
} from 'components/Dialog/PreviewDialog/PreviewDialog.model';
import { buildSheetGrid, SHEET_COLS_MAX, SHEET_ROWS_MAX } from 'components/Dialog/PreviewDialog/viewers/sheetGrid';
import { formatMediaTime } from 'components/Dialog/PreviewDialog/viewers/mediaTime';
import type { ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

const resolved = (over: Partial<ResolvedPreviewFile>): ResolvedPreviewFile => ({
    src: 'blob:x',
    isObjectUrl: true,
    ...over,
});

describe('previewKindOf', () => {
    it.each([
        ['report.PDF', 'document'],
        ['notes.docx', 'word'],
        ['budget.xlsx', 'sheet'],
        ['old.xls', 'sheet'],
        ['deck.pptx', 'slides'],
        ['readme.md', 'markdown'],
        ['letter.rtf', 'rtf'],
        ['todo.txt', 'text'],
        ['data.csv', 'text'],
        ['app.tsx', 'code'],
        ['config.json', 'code'],
        ['main.py', 'code'],
        ['index.html', 'code'],
        ['analysis.ipynb', 'notebook'],
        ['Dockerfile', 'code'],
        ['.gitignore', 'code'],
        ['App.vue', 'code'],
        ['lib.rs', 'code'],
        ['song.mp3', 'audio'],
        ['voice.m4a', 'audio'],
        ['clip.webm', 'video'],
        ['clip.mov', 'video'],
        ['logo.svg', 'photo'],
        ['photo.jpeg', 'photo'],
    ] as const)('%s is %s', (name, kind) => {
        expect(previewKindOf(name)).toBe(kind);
    });

    it('falls back to the mime type and refuses unknown files', () => {
        expect(previewKindOf('scan', 'image/png')).toBe('photo');
        expect(previewKindOf('track', 'audio/x-wav')).toBe('audio');
        expect(previewKindOf('notes', 'text/plain')).toBe('text');
        expect(previewKindOf('archive.zip', 'application/zip')).toBeNull();
        expect(previewKindOf('legacy.doc', 'application/msword')).toBeNull();
    });
});

describe('codeLanguageOf', () => {
    it('maps extensions to highlighter languages', () => {
        expect(codeLanguageOf('server.mts')).toBe('typescript');
        expect(codeLanguageOf('index.HTM')).toBe('xml');
        expect(codeLanguageOf('core.cljs')).toBe('clojure');
        expect(codeLanguageOf('main.go')).toBe('go');
        expect(codeLanguageOf('docker/Dockerfile')).toBe('dockerfile');
        expect(codeLanguageOf('Makefile')).toBe('makefile');
        expect(codeLanguageOf('App.vue')).toBe('xml');
    });

    it('reads code mime types', () => {
        expect(previewKindOf('script', 'text/javascript')).toBe('code');
        expect(previewKindOf('payload', 'application/json')).toBe('code');
        expect(previewKindOf('notes', 'text/plain')).toBe('text');
    });
});

describe('preview labels', () => {
    it('keeps names of files without an extension', () => {
        expect(downloadFilename({ label: 'Dockerfile', type: 'code' })).toBe('Dockerfile');
    });

    it('keeps a matching file name for downloads and names the kind on errors', () => {
        expect(downloadFilename({ label: 'deck.pptx', type: 'slides' })).toBe('deck.pptx');
        expect(downloadFilename({ label: 'Photo 1', type: 'photo' })).toMatch(/^\d+\.webp$/);
        expect(previewErrorText({ type: 'sheet' })).toBe('Could not load spreadsheet');
        expect(previewErrorText({})).toBe('Could not load photo');
    });

    it('lets only photos and videos keep their natural width', () => {
        expect(fillsPreviewWidth(resolved({ type: 'photo' }))).toBe(false);
        expect(fillsPreviewWidth(resolved({ type: 'video' }))).toBe(false);
        expect(fillsPreviewWidth(resolved({ type: 'audio' }))).toBe(true);
        expect(fillsPreviewWidth(resolved({ type: 'photo', error: true }))).toBe(true);
    });

    it('counts pages with an optional sheet name', () => {
        expect(pageCounterText(2, 9)).toBe('2 / 9');
        expect(pageCounterText(1, 3, 'Summary')).toBe('Summary · 1 / 3');
    });

    it('offers no download for a file that failed to load', () => {
        expect(previewMenuItems(resolved({ error: true }), false, false)).toEqual([]);
    });
});

describe('buildSheetGrid', () => {
    it('spans merged cells and drops the cells they cover', () => {
        const grid = buildSheetGrid(
            [
                ['Title', '', 'x'],
                ['a', 'b', 'c'],
            ],
            { s: { r: 0, c: 0 }, e: { r: 1, c: 2 } },
            [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }],
        );
        expect(grid.columns).toEqual([0, 1, 2]);
        expect(grid.rows[0]).toEqual([
            { key: '0:0', text: 'Title', rowSpan: 1, colSpan: 2 },
            { key: '0:2', text: 'x' },
        ]);
        expect(grid.rows[1]!.map(({ text }) => text)).toEqual(['a', 'b', 'c']);
        expect(grid.truncated).toBe(false);
    });

    it('keeps the sheet offset and caps huge sheets', () => {
        const grid = buildSheetGrid(
            [],
            { s: { r: 4, c: 2 }, e: { r: 4 + SHEET_ROWS_MAX + 10, c: 2 + SHEET_COLS_MAX } },
            [],
        );
        expect(grid.firstRow).toBe(4);
        expect(grid.rows).toHaveLength(SHEET_ROWS_MAX);
        expect(grid.columns).toHaveLength(SHEET_COLS_MAX);
        expect(grid.columns[0]).toBe(2);
        expect(grid.truncated).toBe(true);
    });
});

describe('formatMediaTime', () => {
    it('formats minutes and hours', () => {
        expect(formatMediaTime(0)).toBe('0:00');
        expect(formatMediaTime(65.4)).toBe('1:05');
        expect(formatMediaTime(3725)).toBe('1:02:05');
        expect(formatMediaTime(Number.NaN)).toBe('0:00');
    });
});
