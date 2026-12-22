import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useAuthContext } from 'providers/AuthProvider';
import { isNoteAlignment } from 'components/NoteEditor/noteFormat';
import { NoteService } from 'services/NoteService';
import { AuthService } from 'services/AuthService';
import { queueSignal } from 'services/apiClient';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { createNoteDraft } from './noteDraft';
import type { LocalNoteDraft } from './noteDraft';

function readLocalDraft(raw: string): LocalNoteDraft | null {
    try {
        const value: unknown = JSON.parse(raw);
        if (typeof value !== 'object' || value === null) return null;
        const { content, base } = value as Record<string, unknown>;
        return typeof content === 'string' && typeof base === 'string' ? { content, base } : null;
    } catch {
        return null;
    }
}

export function useNoteDraft() {
    const { user } = useAuthContext();
    const scoped = useScopedStorage();
    const employeeId = user?.id;
    const createSession = () => {
        const keys = ScopedKey.drawer.note;
        const alignment = scoped.get(keys.alignment, 'right');
        const localDraft = readLocalDraft(scoped.get(keys.draft, 'null'));
        if (!localDraft) scoped.remove(keys.draft);
        return {
            scoped,
            draft: createNoteDraft({
                serverContent: user?.note ?? scoped.get(keys.text, ''),
                localDraft,
                alignment: isNoteAlignment(alignment) ? alignment : 'right',
                persist: (content, dirty, base) => {
                    if (dirty) {
                        scoped.set(keys.draft, JSON.stringify({ content, base }));
                    } else {
                        scoped.set(keys.text, content);
                        if (readLocalDraft(scoped.get(keys.draft, 'null'))?.content === content)
                            scoped.remove(keys.draft);
                    }
                },
                dropDraft: () => scoped.remove(keys.draft),
                persistAlignment: (value) => scoped.set(keys.alignment, value),
                save: (content) => (employeeId ? NoteService.saveNote(content, employeeId) : Promise.resolve()),
            }),
        };
    };
    const [session, setSession] = useState(createSession);
    let activeSession = session;
    if (session.scoped !== scoped) {
        activeSession = createSession();
        setSession(activeSession);
    }
    const { draft } = activeSession;

    useEffect(() => {
        draft.start();
        const unsubscribeWipe = queueSignal.onSessionWipe(draft.discard);
        const unsubscribeRefresh = AuthService.onSessionRefresh((request) => {
            const apply = draft.beginRefresh();
            void request.then((result) => {
                if (result.success && result.session.employee.id === employeeId) apply(result.session.employee.note);
            });
        });
        return () => {
            unsubscribeWipe();
            unsubscribeRefresh();
            draft.dispose();
        };
    }, [draft, employeeId]);

    useSocketEvents({ 'employees:note:modify': ({ content }) => draft.receive(content) }, [draft]);

    return draft;
}

export function useNoteDrawerViewModel(draft: ReturnType<typeof createNoteDraft>, isOpen: boolean) {
    const { enqueue } = useToastContext();
    const isOpenRef = useRef(isOpen);
    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);
    useEffect(
        () =>
            draft.setConfirm(({ send, revert, reopen, leave }) =>
                enqueueUndoable(enqueue, {
                    message: 'Note will be updated',
                    failure: 'Failed to update note',
                    global: true,
                    replaceKey: 'note',
                    onLeave: leave,
                    commit: send,
                    revert,
                    reopen: () => {
                        if (isOpenRef.current) reopen();
                    },
                }),
            ),
        [draft, enqueue],
    );
    const { content, alignment, focusRequested } = useSyncExternalStore(
        draft.subscribe,
        draft.getSnapshot,
        draft.getSnapshot,
    );
    return {
        content,
        focusRequested,
        onFocusHandled: draft.clearFocusRequest,
        setContent: draft.setContent,
        alignment,
        setAlignment: draft.setAlignment,
        handleBlur: draft.flush,
    };
}
