import { useEffect, useState, useSyncExternalStore } from 'react';
import { ScopedKey } from 'hooks/useLocalStorage';
import { useScopedStorage } from 'hooks/useScopedStorage';
import { useSocketEvents } from 'hooks/useSocketEvents';
import { useAuthContext } from 'providers/AuthProvider';
import { useChangedElsewhereNotice } from 'components/Dialog/ContentDialog/ContentDialog.viewmodel';
import { isNoteAlignment } from 'components/NoteEditor/noteFormat';
import { NoteService } from 'services/NoteService';
import { AuthService } from 'services/AuthService';
import { queueSignal } from 'services/apiClient';
import { createNoteDraft } from './noteDraft';

function readLocalDraft(raw: string): string | null {
    try {
        const value: unknown = JSON.parse(raw);
        return typeof value === 'string' ? value : null;
    } catch {
        return null;
    }
}

export function useNoteDraft() {
    const { user } = useAuthContext();
    const scoped = useScopedStorage();
    const notifyConflict = useChangedElsewhereNotice();
    const employeeId = user?.id;
    const createSession = () => {
        const keys = ScopedKey.drawer.note;
        const alignment = scoped.get(keys.alignment, 'right');
        return {
            scoped,
            draft: createNoteDraft({
                serverContent: user?.note ?? scoped.get(keys.text, ''),
                localDraft: readLocalDraft(scoped.get(keys.draft, 'null')),
                alignment: isNoteAlignment(alignment) ? alignment : 'right',
                persist: (content, dirty) => {
                    const stored = JSON.stringify(content);
                    if (dirty) {
                        scoped.set(keys.draft, stored);
                    } else {
                        scoped.set(keys.text, content);
                        // Another tab may already have written a newer local draft.
                        if (scoped.get(keys.draft, '') === stored) scoped.remove(keys.draft);
                    }
                },
                persistAlignment: (value) => scoped.set(keys.alignment, value),
                save: (content) => (employeeId ? NoteService.saveNote(content, employeeId) : Promise.resolve()),
                notifyConflict,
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
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') draft.flush();
        };
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('pagehide', draft.flush);
        const unsubscribeWipe = queueSignal.onSessionWipe(draft.discard);
        const unsubscribeRefresh = AuthService.onSessionRefresh((request) => {
            const apply = draft.beginRefresh();
            void request.then((result) => {
                if (result.success && result.session.employee.id === employeeId) apply(result.session.employee.note);
            });
        });
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('pagehide', draft.flush);
            unsubscribeWipe();
            unsubscribeRefresh();
            draft.dispose();
        };
    }, [draft, employeeId]);

    useSocketEvents({ 'employees:note:modify': ({ content }) => draft.receive(content) }, [draft]);

    return draft;
}

export function useNoteDrawerViewModel(draft: ReturnType<typeof createNoteDraft>) {
    const { content, alignment } = useSyncExternalStore(draft.subscribe, draft.getSnapshot, draft.getSnapshot);
    return {
        content,
        setContent: draft.setContent,
        alignment,
        setAlignment: draft.setAlignment,
        handleBlur: draft.flush,
    };
}
