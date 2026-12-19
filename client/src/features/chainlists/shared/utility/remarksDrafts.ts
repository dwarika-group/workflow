import { useEffect } from 'react';

interface RemarksDraft {
    text: string;
    base: string;
}

type Listener = () => void;

const listeners = new Set<Listener>();
const drafts = new Map<string, RemarksDraft>();

export function restoreRemarksDraft(taskId: string, draft: RemarksDraft): void {
    drafts.set(taskId, draft);
    listeners.forEach((listener) => listener());
}

function takeRemarksDraft(taskId: string): RemarksDraft | undefined {
    const draft = drafts.get(taskId);
    drafts.delete(taskId);
    return draft;
}

export function useRemarksDraft(taskId: string, apply: (text: string, base: string) => void): void {
    useEffect(() => {
        const check = () => {
            const draft = takeRemarksDraft(taskId);
            if (draft) apply(draft.text, draft.base);
        };
        check();
        listeners.add(check);
        return () => {
            listeners.delete(check);
        };
    }, [taskId, apply]);
}
