import { VirtualizedGrid } from 'layouts';
import { DisputeItem } from 'features/performance/disputes/series';
import { PERFORMANCE_CARD_GRID_MIN } from 'features/performance/shared/PerformanceGrid.model';
import type { DisputeItemRecordProps } from './DisputeItemRecord.types';

export function DisputeItemRecord({ disputes, hasFab, hasNextPage, onReachedEnd }: DisputeItemRecordProps) {
    if (disputes.length === 0) return null;

    return (
        <VirtualizedGrid
            items={disputes}
            minItemWidth={PERFORMANCE_CARD_GRID_MIN}
            hasFab={hasFab}
            getKey={(d) => d.id}
            hasNextPage={hasNextPage}
            onLoadMore={onReachedEnd}
            renderItem={(d, index) => <DisputeItem key={d.id} item={d} index={index} />}
        />
    );
}
