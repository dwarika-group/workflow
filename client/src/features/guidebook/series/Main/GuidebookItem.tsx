import { memo } from 'react';
import { ContentCard } from 'components';
import type { GuidebookItemProps } from './GuidebookItem.types';

export default memo(function GuidebookItem({ item, index, isMenuOpen, onMenuOpen }: GuidebookItemProps) {
    const chapterLabel = `${item.chapterCount} ${item.chapterCount === 1 ? 'chapter' : 'chapters'}`;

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
            rightChip={{ label: chapterLabel }}
        />
    );
});
