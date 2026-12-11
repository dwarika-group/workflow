import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

export type DialogMode = 'compose' | 'view';

export interface SearchState {
    scope: object;
    broadcasts: BroadcastItemData[];
    page: number;
    hasNext: boolean;
}
