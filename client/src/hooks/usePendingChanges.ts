import { useEffect, useMemo, useState } from 'react';
import { applyPendingChanges, subscribeStore } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';

export function usePendingChanges<T extends { id: string }, R extends { id: string } = T>(
    employeeId: string | null | undefined,
    store: IndexedDbStore,
    items: T[],
    toItem?: (record: R, item: T) => T,
): T[] {
    const [revision, setRevision] = useState(0);
    useEffect(() => {
        if (!employeeId) return;
        return subscribeStore(employeeId, store, () => setRevision((current) => current + 1));
    }, [employeeId, store]);
    return useMemo(
        () => applyPendingChanges(employeeId, store, items, toItem),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [employeeId, store, items, toItem, revision],
    );
}
