import { createContext, useContext } from 'react';

export const DIALOG_EXIT_MS = 300;

let sequence = 0;

export const nextDialogId = () => `dialog-${++sequence}`;

export interface DialogInstance<T> {
    id: string;
    data: T;
    isOpen: boolean;
}

export const openInstance = <T>(instances: DialogInstance<T>[], id: string, data: T): DialogInstance<T>[] => [
    ...instances,
    { id, data, isOpen: true },
];

export const closeInstance = <T>(instances: DialogInstance<T>[], id: string): DialogInstance<T>[] =>
    instances.some((instance) => instance.id === id && instance.isOpen)
        ? instances.map((instance) => (instance.id === id ? { ...instance, isOpen: false } : instance))
        : instances;

export const removeInstance = <T>(instances: DialogInstance<T>[], id: string): DialogInstance<T>[] =>
    instances.filter((instance) => instance.id !== id);

export const updateInstances = <T>(instances: DialogInstance<T>[], updater: (data: T) => T): DialogInstance<T>[] => {
    let changed = false;
    const next = instances.map((instance) => {
        const data = updater(instance.data);
        if (data === instance.data) return instance;
        changed = true;
        return { ...instance, data };
    });
    return changed ? next : instances;
};

export const DialogInstanceId = createContext<string | undefined>(undefined);

export const useDialogInstanceId = () => useContext(DialogInstanceId);
