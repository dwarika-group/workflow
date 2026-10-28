import type { Discredit } from 'features/performance/discredit/dialog';

export interface DiscreditItemRecordProps {
    discredits: Discredit[];
    pendingAddIds: Set<string>;
    canWrite: boolean;
    hasFab?: boolean;
    onEdit: (id: string) => void;
    onWithdraw: (id: string) => void;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
}
