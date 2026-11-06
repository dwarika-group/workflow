import { useSyncExternalStore } from 'react';
import { getRemovedFiles, subscribeRemovedFiles } from 'features/chainlists/shared/utility/removedFiles';

export const useRemovedFiles = (): ReadonlySet<string> => useSyncExternalStore(subscribeRemovedFiles, getRemovedFiles);
