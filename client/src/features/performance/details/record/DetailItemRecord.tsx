import { VirtualizedGrid } from 'layouts';
import { DetailItem } from 'features/performance/details/series';
import { DETAIL_ITEM_GRID_MIN } from './DetailItemRecord.model';
import type { DetailItemRecordProps } from './DetailItemRecord.types';

export function DetailItemRecord({ details, hasFab, hasNextPage, onReachedEnd }: DetailItemRecordProps) {
    if (details.length === 0) return null;

    return (
        <VirtualizedGrid
            items={details}
            minItemWidth={DETAIL_ITEM_GRID_MIN}
            hasFab={hasFab}
            getKey={(d) => d.id}
            hasNextPage={hasNextPage}
            onLoadMore={onReachedEnd}
            renderItem={(d, index) => <DetailItem key={d.id} item={d} index={index} />}
        />
    );
}
