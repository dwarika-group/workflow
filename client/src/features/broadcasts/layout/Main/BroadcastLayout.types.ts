import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';
import type {
    BroadcastDialogPayload,
    BroadcastViewRecord,
} from 'features/broadcasts/dialog/Main/BroadcastDialog.types';

export type DialogMode = 'compose' | 'view';

export interface SearchState {
    scope: object;
    broadcasts: BroadcastItemData[];
    page: number;
    hasNext: boolean;
}

export interface BroadcastDialogInstance {
    mode: DialogMode;
    broadcastId: string | null;
    viewRecord: BroadcastViewRecord | null;
    composeData: BroadcastDialogPayload | null;
    serverErrors?: Record<string, string[]>;
}
