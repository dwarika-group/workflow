import type { DisputeItem as DisputeItemData } from 'features/performance/shared/service/PerformanceService';

export interface DisputeItemProps {
    item: DisputeItemData;
    index?: number;
}
