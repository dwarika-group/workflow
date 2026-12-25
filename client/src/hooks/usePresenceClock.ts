import { useSyncExternalStore } from 'react';
import { readPresenceClock, subscribePresenceClock } from 'utils/presenceClock';

export const usePresenceClock = (): number => useSyncExternalStore(subscribePresenceClock, readPresenceClock);
