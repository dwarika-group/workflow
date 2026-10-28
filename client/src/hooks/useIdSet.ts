import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';

export const addId = (prev: Set<string>, id: string): Set<string> => (prev.has(id) ? prev : new Set(prev).add(id));

export const removeId = (prev: Set<string>, id: string): Set<string> => {
    if (!prev.has(id)) return prev;
    const next = new Set(prev);
    next.delete(id);
    return next;
};

export const addManyIds = (prev: Set<string>, ids: string[]): Set<string> => new Set([...prev, ...ids]);

export const removeManyIds = (prev: Set<string>, ids: string[]): Set<string> => {
    const next = new Set(prev);
    ids.forEach((id) => next.delete(id));
    return next;
};

export const toggleId = (prev: Set<string>, id: string): Set<string> => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
};

export const setIdPresence = (prev: Set<string>, id: string, present: boolean): Set<string> => {
    if (present === prev.has(id)) return prev;
    const next = new Set(prev);
    if (present) next.add(id);
    else next.delete(id);
    return next;
};

export interface IdSetApi {
    ids: Set<string>;
    setIds: Dispatch<SetStateAction<Set<string>>>;
    add: (id: string) => void;
    remove: (id: string) => void;
    addMany: (ids: string[]) => void;
    removeMany: (ids: string[]) => void;
    toggle: (id: string) => void;
    setPresence: (id: string, present: boolean) => void;
}

export function useIdSet(initial: Set<string> = new Set()): IdSetApi {
    const [ids, setIds] = useState<Set<string>>(initial);

    const add = useCallback((id: string) => setIds((prev) => addId(prev, id)), []);
    const remove = useCallback((id: string) => setIds((prev) => removeId(prev, id)), []);
    const addMany = useCallback((values: string[]) => setIds((prev) => addManyIds(prev, values)), []);
    const removeMany = useCallback((values: string[]) => setIds((prev) => removeManyIds(prev, values)), []);
    const toggle = useCallback((id: string) => setIds((prev) => toggleId(prev, id)), []);
    const setPresence = useCallback(
        (id: string, present: boolean) => setIds((prev) => setIdPresence(prev, id, present)),
        [],
    );

    return { ids, setIds, add, remove, addMany, removeMany, toggle, setPresence };
}
