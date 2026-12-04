import type { DisputeItem } from 'features/performance/shared/service/PerformanceService';

export interface DisputeItemRecordProps {
    disputes: DisputeItem[];
    hasFab?: boolean;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
}
