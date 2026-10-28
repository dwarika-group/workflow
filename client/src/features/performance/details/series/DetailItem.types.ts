import type { DetailItem as DetailItemData } from 'features/performance/shared/service/PerformanceService';

export interface DetailItemProps {
    item: DetailItemData;
    index?: number;
}
