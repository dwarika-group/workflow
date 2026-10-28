import { memo } from 'react';
import { formatShortDate } from 'components';
import { ContentCard } from 'components';
import type { DiscreditItemProps } from './DiscreditItem.types';

export const DiscreditItem = memo(function DiscreditItem({
    item,
    canWrite,
    isMenuOpen,
    index,
    onMenuOpen,
}: DiscreditItemProps) {
    return (
        <ContentCard
            id={item.id}
            index={index}
            primaryText={item.text}
            primaryWrap
            isMenuOpen={isMenuOpen}
            onMenuOpen={canWrite ? onMenuOpen : undefined}
            leftChip={{ label: formatShortDate(item.timestamp) }}
            rightChip={{ label: `Deducted ${Math.abs(item.points)} points` }}
        />
    );
});
