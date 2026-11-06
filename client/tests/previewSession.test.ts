import { describe, it, expect, vi } from 'vitest';
import {
    MIN_OPEN_MS,
    followPublishedSource,
    followWithdrawnSource,
    isSamePreviewFile,
    openSession,
    orderPreviewFiles,
    rekeySession,
    releasePreviewFiles,
} from 'providers/PreviewProvider/PreviewProvider.session';
import type { PreviewOwners, PreviewSession } from 'providers/PreviewProvider/PreviewProvider.session';
import type { PreviewSource, ResolvedPreviewFile } from 'providers/PreviewProvider/PreviewProvider.types';

const photo = (url: string) => ({ url, type: 'photo' as const });
const source = (...urls: string[]): PreviewSource => ({ files: urls.map(photo), onRemove: () => {} });
const owners = (...entries: [string, PreviewSource][]): PreviewOwners => new Map(entries);

const session = (overrides: Partial<PreviewSession> = {}): PreviewSession => ({
    key: 'task-files:t1',
    owner: 'card-a',
    source: source('a', 'b'),
    readyAt: 0,
    ...overrides,
});

describe('opening the preview', () => {
    it('waits at least the minimum time before showing', () => {
        expect(openSession(source('a'), undefined, undefined, 5000).readyAt).toBe(5000 + MIN_OPEN_MS);
    });

    it('stays with the card that opened it', () => {
        const opened = openSession(source('a'), { key: 'k', owner: 'card-a' }, owners(['card-b', source('b')]), 0);
        expect(opened.owner).toBe('card-a');
        expect(opened.source.files).toEqual([photo('a')]);
    });

    it('follows a live list already shown for the key when opened by key only', () => {
        const live = source('a', 'b');
        const opened = openSession(source('a'), { key: 'k' }, owners(['record-hook', live]), 0);
        expect(opened.owner).toBe('record-hook');
        expect(opened.source).toBe(live);
    });

    it('is a one-off preview without a key', () => {
        const opened = openSession(source('a'), undefined, owners(['x', source('b')]), 0);
        expect(opened.key).toBeNull();
        expect(opened.owner).toBeNull();
    });
});

describe('live updates while open', () => {
    it('takes new files from the card that opened it', () => {
        const next = source('b');
        expect(followPublishedSource(session(), { key: 'task-files:t1', owner: 'card-a' }, next)?.source).toBe(next);
    });

    it('ignores another card showing the same files', () => {
        expect(followPublishedSource(session(), { key: 'task-files:t1', owner: 'card-b' }, source('z'))).toBeNull();
    });

    it('ignores other keys', () => {
        expect(followPublishedSource(session(), { key: 'task-files:t2', owner: 'card-a' }, source('z'))).toBeNull();
    });

    it('lets the first card that shows the key take over a preview nobody owns', () => {
        const next = followPublishedSource(
            session({ owner: null }),
            { key: 'task-files:t1', owner: 'card-b' },
            source('c'),
        );
        expect(next?.owner).toBe('card-b');
    });

    it('does nothing when the preview is closed', () => {
        expect(followPublishedSource(null, { key: 'task-files:t1', owner: 'card-a' }, source('a'))).toBeNull();
    });
});

describe('when the card that opened it goes away', () => {
    it('hands the preview to another card with the same files', () => {
        const other = source('a', 'b');
        const next = followWithdrawnSource(
            session(),
            { key: 'task-files:t1', owner: 'card-a' },
            owners(['card-b', other]),
        );
        expect(next?.owner).toBe('card-b');
        expect(next?.source).toBe(other);
    });

    it('keeps showing the files without Remove when no card is left', () => {
        const next = followWithdrawnSource(session(), { key: 'task-files:t1', owner: 'card-a' }, undefined);
        expect(next?.owner).toBeNull();
        expect(next?.source.files).toEqual([photo('a'), photo('b')]);
        expect(next?.source.onRemove).toBeUndefined();
    });

    it('ignores cards that did not open it', () => {
        expect(followWithdrawnSource(session(), { key: 'task-files:t1', owner: 'card-b' }, undefined)).toBeNull();
    });
});

describe('when a new entry is saved and gets its real id', () => {
    it('moves the preview to the real id and waits for its card', () => {
        const next = rekeySession(
            session({ key: 'row-files:temp_row_1' }),
            'row-files:temp_row_1',
            'row-files:r1',
            undefined,
        );
        expect(next).toMatchObject({ key: 'row-files:r1', owner: null });
    });

    it('follows the real card right away when it is already shown', () => {
        const real = source('a');
        const next = rekeySession(
            session({ key: 'row-files:temp_row_1' }),
            'row-files:temp_row_1',
            'row-files:r1',
            owners(['card-real', real]),
        );
        expect(next).toMatchObject({ key: 'row-files:r1', owner: 'card-real', source: real });
    });

    it('leaves other previews alone', () => {
        expect(rekeySession(session(), 'row-files:temp_row_1', 'row-files:r1', undefined)).toBeNull();
    });
});

describe('preview files', () => {
    it('shows the location first', () => {
        const location = { location: { lat: 1, lng: 2 } };
        expect(orderPreviewFiles([photo('a'), location, photo('b')])).toEqual([location, photo('a'), photo('b')]);
    });

    it('matches files by address, and unsaved files by their data', () => {
        const blob = new Blob(['x']);
        expect(isSamePreviewFile(photo('a'), { ...photo('a'), label: 'File 2' })).toBe(true);
        expect(isSamePreviewFile(photo('a'), photo('b'))).toBe(false);
        expect(isSamePreviewFile({ blob }, { blob })).toBe(true);
        expect(isSamePreviewFile({ blob }, { blob: new Blob(['x']) })).toBe(false);
    });

    it('frees only what is no longer shown', () => {
        const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
        const destroy = vi.fn(() => Promise.resolve());
        const pdf = { loadingTask: { destroy } } as unknown as ResolvedPreviewFile['pdf'];
        const kept: ResolvedPreviewFile = { url: 'a', src: 'blob:a', isObjectUrl: true, revoke: true };
        const gone: ResolvedPreviewFile = { url: 'b', src: 'blob:b', isObjectUrl: true, revoke: true };
        const document: ResolvedPreviewFile = { url: 'c', src: 'blob:c', isObjectUrl: true, pdf };
        const cached: ResolvedPreviewFile = { url: 'd', src: 'blob:d', isObjectUrl: true };

        releasePreviewFiles([kept, gone, document, cached], [{ ...kept, label: 'File 1' }]);

        expect(revoke.mock.calls).toEqual([['blob:b']]);
        expect(destroy).toHaveBeenCalledTimes(1);
        revoke.mockRestore();
    });
});
