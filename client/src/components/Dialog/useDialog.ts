import { useCallback, useEffect, useRef, useState } from 'react';
import {
    DIALOG_EXIT_MS,
    closeInstance,
    nextDialogId,
    openInstance,
    removeInstance,
    updateInstances,
    type DialogInstance,
} from './instances';

export interface DialogInstances<T> {
    instances: DialogInstance<T>[];
    open: (data: T) => string;
    close: (id: string) => void;
    update: (updater: (data: T) => T) => void;
}

export function useDialog<T>(): DialogInstances<T> {
    const [instances, setInstances] = useState<DialogInstance<T>[]>([]);
    const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

    useEffect(() => {
        const pending = timers.current;
        return () => pending.forEach((timer) => clearTimeout(timer));
    }, []);

    const open = useCallback((data: T) => {
        const id = nextDialogId();
        setInstances((prev) => openInstance(prev, id, data));
        return id;
    }, []);

    const close = useCallback((id: string) => {
        setInstances((prev) => closeInstance(prev, id));
        if (timers.current.has(id)) return;
        timers.current.set(
            id,
            setTimeout(() => {
                timers.current.delete(id);
                setInstances((prev) => removeInstance(prev, id));
            }, DIALOG_EXIT_MS),
        );
    }, []);

    const update = useCallback((updater: (data: T) => T) => {
        setInstances((prev) => updateInstances(prev, updater));
    }, []);

    return { instances, open, close, update };
}
