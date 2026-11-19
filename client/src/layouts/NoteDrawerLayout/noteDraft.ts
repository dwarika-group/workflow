import { NOTE_MAX_LENGTH, readNoteAlignment } from 'components/NoteEditor/noteFormat';
import type { NoteAlignment } from 'components/NoteEditor/noteFormat';

interface NoteDraftOptions {
    serverContent: string;
    localDraft: string | null;
    alignment: NoteAlignment;
    persist: (content: string, dirty: boolean) => void;
    persistAlignment: (alignment: NoteAlignment) => void;
    save: (content: string) => Promise<void>;
    notifyConflict: () => void;
}

/** Owns one employee's draft independently from the editor's selection and DOM. */
export function createNoteDraft(options: NoteDraftOptions) {
    const initialContent = options.localDraft ?? options.serverContent;
    let snapshot = { content: initialContent, alignment: readNoteAlignment(initialContent) ?? options.alignment };
    let dirty = options.localDraft !== null;
    let serverContent = options.serverContent;
    let disposed = false;
    let revision = 0;
    let lastQueued: string | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const earlierSaves = new Set<string>();
    const listeners = new Set<() => void>();

    const cancelTimer = () => {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    };
    const publish = () => listeners.forEach((listener) => listener());
    const flush = () => {
        cancelTimer();
        const { content } = snapshot;
        if (disposed || !dirty || lastQueued === content || content.length > NOTE_MAX_LENGTH) return;
        // The offline queue coalesces past saves, so many intermediate values may never echo.
        if (lastQueued !== null) earlierSaves.add(lastQueued);
        if (earlierSaves.size > 32) earlierSaves.delete(earlierSaves.values().next().value!);
        lastQueued = content;
        void options.save(content).catch(() => {
            if (disposed || lastQueued !== content) return;
            lastQueued = null;
            if (snapshot.content !== content) return;
            cancelTimer();
            timer = setTimeout(flush, 30_000);
        });
    };
    const scheduleSave = () => {
        cancelTimer();
        timer = setTimeout(flush, 250);
    };
    const receive = (content: string) => {
        if (disposed) return;
        revision++;
        const changed = serverContent !== content;
        serverContent = content;
        const earlierEcho = earlierSaves.delete(content);
        if (content === snapshot.content) {
            // Undo can match an older echo while a different save is still in flight.
            if (dirty && (earlierEcho || (lastQueued !== null && lastQueued !== content))) {
                if (lastQueued === content) lastQueued = null;
                flush();
                return;
            }
            dirty = false;
            lastQueued = null;
            earlierSaves.clear();
            cancelTimer();
            options.persist(content, false);
            return;
        }
        if (dirty) {
            if (content === lastQueued) {
                lastQueued = null;
                return;
            }
            if (!earlierEcho && changed) {
                options.notifyConflict();
                // A second tab may have replaced our pending operation in the shared queue.
                if (lastQueued === snapshot.content) {
                    lastQueued = null;
                    scheduleSave();
                }
            }
            return;
        }
        const alignment = readNoteAlignment(content) ?? snapshot.alignment;
        snapshot = { content, alignment };
        options.persist(content, false);
        options.persistAlignment(alignment);
        publish();
    };

    return {
        getSnapshot: () => snapshot,
        subscribe: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        start: () => {
            disposed = false;
            if (dirty) scheduleSave();
        },
        setContent: (content: string) => {
            if (disposed || content === snapshot.content) return;
            revision++;
            const alignment = readNoteAlignment(content) ?? snapshot.alignment;
            snapshot = { content, alignment };
            dirty = true;
            options.persist(content, true);
            options.persistAlignment(alignment);
            scheduleSave();
            publish();
        },
        setAlignment: (alignment: NoteAlignment) => {
            if (disposed || alignment === snapshot.alignment) return;
            revision++;
            snapshot = { ...snapshot, alignment };
            options.persistAlignment(alignment);
            publish();
        },
        receive,
        // A delayed session snapshot must not replace a newer edit or socket message.
        beginRefresh: () => {
            const expectedRevision = ++revision;
            return (content: string) => {
                if (disposed || revision !== expectedRevision) return;
                receive(content);
                if (dirty && snapshot.content !== content) {
                    lastQueued = null;
                    flush();
                }
            };
        },
        flush,
        discard: () => {
            revision++;
            cancelTimer();
            disposed = true;
        },
        dispose: () => {
            revision++;
            flush();
            disposed = true;
            listeners.clear();
        },
    };
}
