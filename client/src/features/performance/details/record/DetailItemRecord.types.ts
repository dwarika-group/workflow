import type { DetailItem } from 'features/performance/shared/service/PerformanceService';

export interface DetailItemRecordProps {
    details: DetailItem[];
    hasFab?: boolean;
    hasNextPage?: boolean;
    onReachedEnd?: () => Promise<void> | void;
}
