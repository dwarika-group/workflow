import type { BroadcastItemData } from 'features/broadcasts/series/Main/BroadcastItem.types';

export interface BroadcastItemRecordProps {
    items: BroadcastItemData[];
    canWrite?: boolean;
    onPreview: (id: string) => Promise<void>;
    onWithdraw: (id: string) => void;
    onDiscontinue: (id: string) => void;
    onResend: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
    pendingAddIds?: Set<string>;
}
