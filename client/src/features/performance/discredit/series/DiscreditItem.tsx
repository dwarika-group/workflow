import { memo } from 'react';
import { formatShortDate } from 'components';
import { TimetableItem } from 'features/timetables/shared/series/TimetableItem';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { DiscreditItemProps } from './DiscreditItem.types';

export const DiscreditItem = memo(function DiscreditItem({
    item,
    canWrite,
    isMenuOpen,
    menuDisabled,
    index,
    onMenuOpen,
}: DiscreditItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const deductor = getEmployeeById(item.deductor_id);
    return (
        <TimetableItem
            id={item.id}
            index={index}
            title={deductor?.name ?? 'Unknown deductor'}
            subtitle={deductor?.designation}
            employeeId={item.deductor_id}
            avatarUrl={deductor?.avatar_url}
            showAvatar
            body={item.text}
            isMenuOpen={isMenuOpen}
            disabled={menuDisabled}
            onMenuOpen={canWrite ? onMenuOpen : undefined}
            dateLabel={formatShortDate(item.timestamp)}
            statusLabel={`-${Math.abs(item.points)} points`}
        />
    );
});
