import { useSyncExternalStore } from 'react';
import { getRemovedRows, subscribeRemovedRows } from 'features/chainlists/shared/utility/removedRows';
import type { RemovedRow } from 'features/chainlists/shared/utility/removedRows';

export const useRemovedRows = (): ReadonlyMap<string, RemovedRow> =>
    useSyncExternalStore(subscribeRemovedRows, getRemovedRows);
