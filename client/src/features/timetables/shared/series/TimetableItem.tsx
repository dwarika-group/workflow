import { memo } from 'react';
import { ContentCard } from 'components';
import type { TimetableItemProps } from './TimetableItem.types';

export const TimetableItem = memo(function TimetableItem({
    id,
    title,
    subtitle,
    body,
    employeeId,
    avatarUrl,
    showAvatar,
    dateLabel,
    statusLabel,
    isMenuOpen,
    disabled,
    index,
    onMenuOpen,
}: TimetableItemProps) {
    return (
        <ContentCard
            id={id}
            index={index}
            leading={showAvatar ? { kind: 'employee', employeeId, avatarUrl } : undefined}
            primaryText={title}
            secondaryText={subtitle}
            body={body}
            bodySelectable
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={disabled}
            leftChip={{ label: dateLabel }}
            rightChip={{ label: statusLabel }}
        />
    );
});
