import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNoteDraft } from 'layouts/NoteDrawerLayout/noteDraft';
import type { NoteChange } from 'layouts/NoteDrawerLayout/noteDraft';
import { NOTE_MAX_LENGTH } from 'components/NoteEditor/noteFormat';

function openDraft(localDraft: string | null = null, sendOnConfirm = true) {
    const persist = vi.fn<(content: string, dirty: boolean) => void>();
    const bases: string[] = [];
    const dropDraft = vi.fn();
    const persistAlignment = vi.fn();
    const save = vi.fn<(content: string) => Promise<void>>().mockResolvedValue(undefined);
    const changes: NoteChange[] = [];
    const draft = createNoteDraft({
        serverContent: 'from server',
        localDraft: localDraft === null ? null : { content: localDraft, base: 'from server' },
        alignment: 'right',
        persist: (content, dirty, base) => {
            persist(content, dirty);
            bases.push(base);
        },
        dropDraft,
        persistAlignment,
        save,
    });
    draft.setConfirm((change) => {
        changes.push(change);
        if (sendOnConfirm) void change.send().catch(() => {});
    });
    draft.start();
    return { draft, persist, bases, dropDraft, persistAlignment, save, changes };
}

beforeEach(() => {
    vi.useFakeTimers();
});
afterEach(() => {
    vi.useRealTimers();
});

describe('employee note draft', () => {
    it('drops a draft written on an older note and opens with the latest note', () => {
        const persist = vi.fn();
        const dropDraft = vi.fn();
        const save = vi.fn<(content: string) => Promise<void>>().mockResolvedValue(undefined);
        const draft = createNoteDraft({
            serverContent: 'latest from another device',
            localDraft: { content: 'typed three days ago', base: 'older note' },
            alignment: 'right',
            persist,
            dropDraft,
            persistAlignment: vi.fn(),
            save,
        });
        draft.setConfirm((change) => void change.send());
        draft.start();
        expect(draft.getSnapshot().content).toBe('latest from another device');
        expect(dropDraft).toHaveBeenCalledOnce();
        draft.flush();
        expect(save).not.toHaveBeenCalled();
        expect(persist).not.toHaveBeenCalled();
    });

    it('keeps a draft written on the latest note and does not drop it', () => {
        const { draft, dropDraft } = openDraft('offline draft');
        expect(draft.getSnapshot().content).toBe('offline draft');
        expect(dropDraft).not.toHaveBeenCalled();
    });

    it("moves the draft base to this device's own save so later typing survives a reload", () => {
        const { draft, bases } = openDraft();
        draft.setContent('a');
        draft.flush();
        draft.setContent('ab');
        expect(bases.at(-1)).toBe('from server');
        draft.receive('a');
        expect(draft.getSnapshot().content).toBe('ab');
        expect(bases.at(-1)).toBe('a');
    });

    it('keeps the draft base when another device saves during typing', () => {
        const { draft, bases } = openDraft();
        draft.setContent('mine');
        draft.receive('theirs');
        expect(draft.getSnapshot().content).toBe('mine');
        draft.setContent('mine again');
        expect(bases.at(-1)).toBe('from server');
    });

    it('stores edits immediately and sends only the latest when editing ends', async () => {
        const { draft, persist, save } = openDraft();
        draft.setContent('first');
        draft.setContent('second');
        expect(persist.mock.calls).toEqual([
            ['first', true],
            ['second', true],
        ]);
        expect(save).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(250);
        expect(save).not.toHaveBeenCalled();
        draft.flush();
        expect(save).toHaveBeenCalledExactlyOnceWith('second');
        expect(save).toHaveBeenCalledTimes(1);
    });

    it('sends only when editing ends, never on unmount, and ignores delayed callbacks after a session wipe', async () => {
        const { draft, save } = openDraft();
        draft.setContent('send on blur');
        draft.flush();
        draft.setContent('send on unmount');
        draft.dispose();
        draft.start();
        const catchUp = draft.beginRefresh();
        draft.setContent('keep for this employee');
        draft.discard();
        catchUp('from a prior session');
        draft.dispose();
        await vi.advanceTimersByTimeAsync(1_000);
        expect(draft.getSnapshot().content).toBe('keep for this employee');
        expect(save.mock.calls).toEqual([['send on blur']]);
    });

    it('preserves new typing when a previous save echoes and acknowledges the latest save silently', () => {
        const { draft, persist } = openDraft();
        draft.setContent('first');
        draft.flush();
        draft.setContent('second');
        const editing = draft.getSnapshot();
        draft.receive('first');
        expect(draft.getSnapshot()).toBe(editing);
        expect(persist).toHaveBeenLastCalledWith('second', true);
        draft.flush();
        draft.receive('second');
        expect(draft.getSnapshot()).toBe(editing);
        expect(persist).toHaveBeenLastCalledWith('second', false);
    });

    it('keeps an edited note when the drawer is unmounted for a PIN lock', () => {
        const { draft, persist } = openDraft();
        const unsubscribe = draft.subscribe(vi.fn());
        draft.setContent('edited before locking');
        unsubscribe();
        draft.receive('edited before locking');

        const reopened = draft.getSnapshot();
        expect(reopened.content).toBe('edited before locking');
        expect(persist.mock.calls).toEqual([
            ['edited before locking', true],
            ['edited before locking', false],
        ]);
    });

    it('sends the result of undo even if an older echo happens to match it', () => {
        const { draft, persist, save } = openDraft();
        draft.setContent('A');
        draft.flush();
        draft.setContent('B');
        draft.flush();
        draft.setContent('A');
        draft.receive('A');
        draft.flush();
        expect(save.mock.calls).toEqual([['A'], ['B'], ['A']]);
        expect(persist).toHaveBeenLastCalledWith('A', true);
        draft.receive('B');
        draft.receive('A');
        expect(persist).toHaveBeenLastCalledWith('A', false);
    });

    it('ignores an old echo that matches a repeated, already queued revision', () => {
        const { draft, persist } = openDraft();
        for (const content of ['A', 'B', 'A']) {
            draft.setContent(content);
            draft.flush();
        }
        draft.receive('A');
        expect(persist).toHaveBeenLastCalledWith('A', true);
        draft.receive('B');
        expect(draft.getSnapshot().content).toBe('A');
        draft.receive('A');
        expect(persist).toHaveBeenLastCalledWith('A', false);
    });

    it('adopts remote edits when clean and lets the user restore previously saved text', () => {
        const { draft, save } = openDraft();
        draft.setContent('my previous text');
        draft.flush();
        draft.receive('my previous text');
        draft.receive('their text');
        expect(draft.getSnapshot().content).toBe('their text');
        draft.setContent('my previous text');
        draft.flush();
        expect(save.mock.calls).toEqual([['my previous text'], ['my previous text']]);
    });

    it('preserves dirty text on a conflicting remote deletion and sends it again only when editing ends', async () => {
        const { draft, save } = openDraft();
        draft.setContent('my draft');
        draft.flush();
        draft.receive('');
        draft.receive('');
        expect(draft.getSnapshot().content).toBe('my draft');
        await vi.advanceTimersByTimeAsync(30_000);
        expect(save.mock.calls).toEqual([['my draft']]);
        draft.flush();
        expect(save.mock.calls).toEqual([['my draft'], ['my draft']]);
    });

    it('recovers the offline draft after reload and clears it when reconnect confirms delivery', async () => {
        const { draft, save, persist } = openDraft('offline draft');
        expect(draft.getSnapshot().content).toBe('offline draft');
        await vi.advanceTimersByTimeAsync(250);
        expect(save).not.toHaveBeenCalled();
        draft.flush();
        expect(save).toHaveBeenCalledExactlyOnceWith('offline draft');
        draft.beginRefresh()('from server');
        expect(save.mock.calls).toEqual([['offline draft']]);
        draft.flush();
        expect(save.mock.calls).toEqual([['offline draft'], ['offline draft']]);
        draft.beginRefresh()('offline draft');
        expect(persist).toHaveBeenLastCalledWith('offline draft', false);
        draft.receive('saved by another device');
        expect(draft.getSnapshot().content).toBe('saved by another device');
    });

    it('applies fresh reconnect snapshots and ignores replies superseded by a socket, edit or later refresh', () => {
        const { draft } = openDraft();
        const first = draft.beginRefresh();
        const second = draft.beginRefresh();
        second('missed offline');
        first('old server snapshot');
        expect(draft.getSnapshot().content).toBe('missed offline');
        const beforeSocket = draft.beginRefresh();
        draft.receive('live update');
        beforeSocket('out of date');
        expect(draft.getSnapshot().content).toBe('live update');
        const beforeEdit = draft.beginRefresh();
        draft.setContent('new typing');
        beforeEdit('out of date');
        expect(draft.getSnapshot().content).toBe('new typing');
    });

    it('keeps a failed save for the next time editing ends and keeps a newer draft if the failure is late', async () => {
        const { draft, save } = openDraft();
        save.mockRejectedValueOnce(new Error('storage unavailable'));
        draft.setContent('retry this');
        draft.flush();
        await vi.advanceTimersByTimeAsync(30_000);
        expect(save.mock.calls).toEqual([['retry this']]);
        draft.flush();
        expect(save.mock.calls).toEqual([['retry this'], ['retry this']]);
        let reject!: (reason: Error) => void;
        save.mockReturnValueOnce(
            new Promise<void>((_, fail) => {
                reject = fail;
            }),
        );
        draft.setContent('old');
        draft.flush();
        draft.setContent('new');
        reject(new Error('storage unavailable'));
        await vi.advanceTimersByTimeAsync(250);
        expect(save).toHaveBeenLastCalledWith('old');
        draft.flush();
        expect(save).toHaveBeenLastCalledWith('new');
    });

    it('keeps an oversized draft on the device and resumes syncing when it fits', () => {
        const { draft, save, persist } = openDraft();
        const tooLarge = 'x'.repeat(NOTE_MAX_LENGTH + 1);
        draft.setContent(tooLarge);
        draft.flush();
        expect(persist).toHaveBeenLastCalledWith(tooLarge, true);
        expect(save).not.toHaveBeenCalled();
        draft.setContent('fits');
        draft.flush();
        expect(save).toHaveBeenCalledExactlyOnceWith('fits');
    });

    it('keeps the local alignment preference when a remote document arrives', () => {
        const rich = (alignment: string) =>
            JSON.stringify({
                format: 'workflow.note',
                version: 1,
                alignment,
                content: { type: 'doc', content: [{ type: 'paragraph' }] },
            });
        const original = rich('left');
        const { draft, persistAlignment } = openDraft(original);
        expect(draft.getSnapshot().alignment).toBe('right');
        draft.setAlignment('left');
        draft.receive(original);
        draft.receive(rich('center'));
        expect(draft.getSnapshot().alignment).toBe('left');
        expect(persistAlignment).toHaveBeenCalledExactlyOnceWith('left');
    });

    it('waits for the undo toast, puts the previous note back on undo and can bring the typed text back', () => {
        const { draft, save, changes, persist } = openDraft(null, false);
        draft.setContent('typed');
        draft.flush();
        draft.flush();
        expect(changes).toHaveLength(1);
        expect(save).not.toHaveBeenCalled();

        changes[0]!.revert();
        expect(draft.getSnapshot().content).toBe('from server');
        expect(persist).toHaveBeenLastCalledWith('from server', false);

        changes[0]!.reopen();
        expect(draft.getSnapshot()).toMatchObject({ content: 'typed', focusRequested: true });
        draft.clearFocusRequest();
        expect(draft.getSnapshot().focusRequested).toBe(false);

        draft.flush();
        expect(changes).toHaveLength(2);
        void changes[1]!.send();
        expect(save).toHaveBeenCalledExactlyOnceWith('typed');
    });

    it('keeps a pending undo change when a refresh or old echo arrives before the toast ends', () => {
        const { draft, save, changes, persist } = openDraft(null, false);
        draft.setContent('typed');
        draft.flush();
        const refresh = draft.beginRefresh();
        refresh('from server');
        draft.receive('from server');
        expect(draft.getSnapshot().content).toBe('typed');
        expect(persist).toHaveBeenLastCalledWith('typed', true);
        draft.flush();
        expect(changes).toHaveLength(1);

        void changes[0]!.send();
        expect(save).toHaveBeenCalledExactlyOnceWith('typed');
    });

    it('lets a replacing change undo back to the note before the first unsaved change', () => {
        const { draft, save, changes } = openDraft(null, false);
        draft.setContent('first');
        draft.flush();
        draft.setContent('second');
        draft.flush();
        expect(changes).toHaveLength(2);

        changes[1]!.revert();
        expect(draft.getSnapshot().content).toBe('from server');
        expect(save).not.toHaveBeenCalled();
    });

    it('starts a fresh change once the earlier toast is leaving', async () => {
        const { draft, save, changes } = openDraft(null, false);
        draft.setContent('first');
        draft.flush();
        changes[0]!.leave();
        await changes[0]!.send();
        draft.setContent('second');
        draft.flush();

        changes[1]!.revert();
        expect(draft.getSnapshot().content).toBe('first');
        expect(save.mock.calls).toEqual([['first']]);
    });
});
