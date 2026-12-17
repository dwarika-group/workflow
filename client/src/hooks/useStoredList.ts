import { useEffect, useState } from 'react';
import { readStoredList, subscribeStore } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import { jsonEqual } from 'utils/pagination';

const EMPTY: never[] = [];

const keepUnchanged = <T extends { id: string }>(previous: T[], next: T[]): T[] => {
    const previousById = new Map(previous.map((item) => [item.id, item]));
    const merged = next.map((item) => {
        const existing = previousById.get(item.id);
        return existing && jsonEqual(existing, item) ? existing : item;
    });
    return merged.length === previous.length && merged.every((item, index) => item === previous[index])
        ? previous
        : merged;
};

export function useStoredList<T extends { id: string }>(employeeId: string | null, store: IndexedDbStore): T[] {
    const [state, setState] = useState<{ owner: string | null; store: IndexedDbStore; items: T[] }>({
        owner: null,
        store,
        items: EMPTY,
    });

    useEffect(() => {
        if (!employeeId) return;
        let active = true;
        let latest = 0;
        const load = () => {
            const ticket = ++latest;
            void readStoredList<T>(employeeId, store).then((items) => {
                if (!active || ticket !== latest) return;
                setState((previous) => {
                    if (previous.owner !== employeeId || previous.store !== store) {
                        return { owner: employeeId, store, items };
                    }
                    const kept = keepUnchanged(previous.items, items);
                    return kept === previous.items ? previous : { ...previous, items: kept };
                });
            });
        };
        const unsubscribe = subscribeStore(employeeId, store, load);
        load();
        return () => {
            active = false;
            unsubscribe();
        };
    }, [employeeId, store]);

    return state.owner === employeeId && state.store === store ? state.items : EMPTY;
}
