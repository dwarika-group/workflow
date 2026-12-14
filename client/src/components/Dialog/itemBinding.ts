import { createContext, useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';

export const DialogItemPresence = createContext(true);

export function hasDialogItem<T extends { id: string }>(items: readonly T[], id: string | null | undefined) {
    return id == null || items.some((item) => item.id === id);
}

const alwaysPresent = () => true;
const noSubscription = () => () => {};

export function useDialogItemOpen(
    isOpen: boolean,
    onDismiss: () => void,
    itemPresent = true,
    binding?: DialogItemBinding,
) {
    const parentPresent = useContext(DialogItemPresence);
    const getSnapshot = binding?.isPresent ?? alwaysPresent;
    const boundItemPresent = useSyncExternalStore(binding?.subscribe ?? noSubscription, getSnapshot, getSnapshot);
    const present = parentPresent && itemPresent && boundItemPresent;

    useEffect(() => {
        if (isOpen && !present) onDismiss();
    }, [isOpen, present, onDismiss]);

    return isOpen && present;
}

export interface DialogItemBinding {
    isPresent: () => boolean;
    rebind: BindDialogItem;
    subscribe: (listener: () => void) => () => void;
}

export type BindDialogItem = (id: string) => DialogItemBinding;

export const DialogListBinding = createContext<BindDialogItem | null>(null);

export function useBindDialogItems(ids: readonly string[]): BindDialogItem {
    const [source] = useState(() => {
        let current = new Set<string>();
        const listeners = new Set<() => void>();
        const bind: BindDialogItem = (id) => ({
            isPresent: () => current.has(id),
            rebind: bind,
            subscribe(listener) {
                listeners.add(listener);
                return () => listeners.delete(listener);
            },
        });
        return {
            bind,
            update(next: readonly string[]) {
                if (current.size === next.length && next.every((id) => current.has(id))) return;
                current = new Set(next);
                listeners.forEach((listener) => listener());
            },
        };
    });

    useLayoutEffect(() => source.update(ids), [ids, source]);
    useLayoutEffect(() => () => source.update([]), [source]);

    return source.bind;
}
