import { memo } from 'react';
import { ContentCard } from 'components';
import type { GuidebooksItemProps } from './GuidebooksItem.types';

export default memo(function GuidebooksItem({ item, index, isMenuOpen, onMenuOpen }: GuidebooksItemProps) {
    const unit = item.type === 'changelog' ? 'change' : 'module';
    const countLabel = `${item.count} ${unit}${item.count === 1 ? '' : 's'}`;

    return (
        <ContentCard
            id={item.key}
            index={index}
            primaryText={item.title}
            primaryBold
            secondaryText={item.description}
            secondaryLines={3}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            leftChip={{ label: item.dateLabel }}
            rightChip={{ label: countLabel }}
        />
    );
});
