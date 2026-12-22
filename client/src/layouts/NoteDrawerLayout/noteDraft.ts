import { NOTE_MAX_LENGTH } from 'components/NoteEditor/noteFormat';
import type { NoteAlignment } from 'components/NoteEditor/noteFormat';

export interface NoteChange {
    content: string;
    send: () => Promise<void>;
    revert: () => void;
    reopen: () => void;
    leave: () => void;
}

export interface LocalNoteDraft {
    content: string;
    base: string;
}

interface NoteDraftOptions {
    serverContent: string;
    localDraft: LocalNoteDraft | null;
    alignment: NoteAlignment;
    persist: (content: string, dirty: boolean, base: string) => void;
    dropDraft: () => void;
    persistAlignment: (alignment: NoteAlignment) => void;
    save: (content: string) => Promise<string | null | undefined | void>;
}

export function createNoteDraft(options: NoteDraftOptions) {
    const restored = options.localDraft?.base === options.serverContent ? options.localDraft : null;
    if (options.localDraft && !restored) options.dropDraft();
    let snapshot = {
        content: restored ? restored.content : options.serverContent,
        alignment: options.alignment,
        focusRequested: false,
    };
    let dirty = restored !== null;
    let serverContent = options.serverContent;
    let draftBase = serverContent;
    let disposed = false;
    let revision = 0;
    let lastQueued: string | null = null;
    let pending: { content: string; previous: string } | null = null;
    let confirm: ((change: NoteChange) => void) | null = null;
    const earlierSaves = new Set<string>();
    const listeners = new Set<() => void>();

    const publish = () => listeners.forEach((listener) => listener());
    const setDraft = (content: string, nextDirty: boolean) => {
        if (nextDirty && !dirty) draftBase = serverContent;
        snapshot = { ...snapshot, content };
        dirty = nextDirty;
        options.persist(content, nextDirty, draftBase);
    };
    const rebaseDraft = (content: string) => {
        if (draftBase === content) return;
        draftBase = content;
        options.persist(snapshot.content, true, draftBase);
    };
    const send = (content: string): Promise<void> => {
        if (disposed) return Promise.resolve();
        if (lastQueued !== null) earlierSaves.add(lastQueued);
        if (earlierSaves.size > 32) earlierSaves.delete(earlierSaves.values().next().value!);
        lastQueued = content;
        return options.save(content).then(
            (saved) => {
                if (!disposed && typeof saved === 'string' && lastQueued === saved) receive(saved);
            },
            (error: unknown) => {
                if (!disposed && lastQueued === content) lastQueued = null;
                throw error;
            },
        );
    };
    const flush = () => {
        const { content } = snapshot;
        if (
            !confirm ||
            disposed ||
            !dirty ||
            content === pending?.content ||
            content === lastQueued ||
            content.length > NOTE_MAX_LENGTH
        )
            return;
        const previous = pending ? pending.previous : (lastQueued ?? serverContent);
        const change = { content, previous };
        pending = change;
        const settle = () => {
            if (pending === change) pending = null;
        };
        confirm({
            content,
            leave: settle,
            send: () => {
                settle();
                return send(content);
            },
            revert: () => {
                settle();
                if (disposed || snapshot.content !== content) return;
                revision++;
                setDraft(previous, previous !== serverContent);
                publish();
            },
            reopen: () => {
                if (disposed) return;
                if (snapshot.content !== content) {
                    revision++;
                    setDraft(content, true);
                }
                snapshot = { ...snapshot, focusRequested: true };
                publish();
            },
        });
    };
    const receive = (content: string) => {
        if (disposed) return;
        revision++;
        const changed = serverContent !== content;
        serverContent = content;
        const earlierEcho = earlierSaves.delete(content);
        const ownEcho = earlierEcho || content === lastQueued;
        if (content === snapshot.content) {
            if (dirty && (earlierEcho || (lastQueued !== null && lastQueued !== content))) {
                if (lastQueued === content) lastQueued = null;
                rebaseDraft(content);
                return;
            }
            dirty = false;
            lastQueued = null;
            earlierSaves.clear();
            options.persist(content, false, content);
            return;
        }
        if (dirty) {
            if (ownEcho) rebaseDraft(content);
            if (content === lastQueued || (!earlierEcho && changed && lastQueued === snapshot.content))
                lastQueued = null;
            return;
        }
        snapshot = { ...snapshot, content };
        options.persist(content, false, content);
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
        },
        setContent: (content: string) => {
            if (disposed || content === snapshot.content) return;
            revision++;
            setDraft(content, true);
            publish();
        },
        setAlignment: (alignment: NoteAlignment) => {
            if (disposed || alignment === snapshot.alignment) return;
            snapshot = { ...snapshot, alignment };
            options.persistAlignment(alignment);
            publish();
        },
        setConfirm: (handler: (change: NoteChange) => void) => {
            confirm = handler;
            return () => {
                if (confirm === handler) confirm = null;
            };
        },
        clearFocusRequest: () => {
            if (!snapshot.focusRequested) return;
            snapshot = { ...snapshot, focusRequested: false };
            publish();
        },
        receive,
        beginRefresh: () => {
            const expectedRevision = ++revision;
            return (content: string) => {
                if (disposed || revision !== expectedRevision) return;
                receive(content);
                if (dirty && lastQueued === snapshot.content && snapshot.content !== content) lastQueued = null;
            };
        },
        flush,
        discard: () => {
            revision++;
            disposed = true;
        },
        dispose: () => {
            revision++;
            disposed = true;
            listeners.clear();
        },
    };
}
