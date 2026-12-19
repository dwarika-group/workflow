import { NOTE_MAX_LENGTH } from 'components/NoteEditor/noteFormat';
import type { NoteAlignment } from 'components/NoteEditor/noteFormat';

export interface NoteChange {
    content: string;
    send: () => Promise<void>;
    revert: () => void;
    reopen: () => void;
    leave: () => void;
}

interface NoteDraftOptions {
    serverContent: string;
    localDraft: string | null;
    alignment: NoteAlignment;
    persist: (content: string, dirty: boolean) => void;
    persistAlignment: (alignment: NoteAlignment) => void;
    save: (content: string) => Promise<string | null | undefined | void>;
}

export function createNoteDraft(options: NoteDraftOptions) {
    const initialContent = options.localDraft ?? options.serverContent;
    let snapshot = { content: initialContent, alignment: options.alignment, focusRequested: false };
    let dirty = options.localDraft !== null;
    let serverContent = options.serverContent;
    let disposed = false;
    let revision = 0;
    let lastQueued: string | null = null;
    let pending: { content: string; previous: string } | null = null;
    let confirm: ((change: NoteChange) => void) | null = null;
    const earlierSaves = new Set<string>();
    const listeners = new Set<() => void>();

    const publish = () => listeners.forEach((listener) => listener());
    const setDraft = (content: string, nextDirty: boolean) => {
        snapshot = { ...snapshot, content };
        dirty = nextDirty;
        options.persist(content, nextDirty);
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
        if (content === snapshot.content) {
            if (dirty && (earlierEcho || (lastQueued !== null && lastQueued !== content))) {
                if (lastQueued === content) lastQueued = null;
                return;
            }
            dirty = false;
            lastQueued = null;
            earlierSaves.clear();
            options.persist(content, false);
            return;
        }
        if (dirty) {
            if (content === lastQueued || (!earlierEcho && changed && lastQueued === snapshot.content))
                lastQueued = null;
            return;
        }
        snapshot = { ...snapshot, content };
        options.persist(content, false);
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
