import { memo } from 'react';
import { formatShortDate } from 'components';
import { TimetableItem } from 'features/timetables/shared/series/TimetableItem';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { DiscreditItemProps } from './DiscreditItem.types';

export const DiscreditItem = memo(function DiscreditItem({
    item,
    canWrite,
    isMenuOpen,
    index,
    onMenuOpen,
}: DiscreditItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const deductor = item.deductor_id ? getEmployeeById(item.deductor_id) : undefined;
    return (
        <TimetableItem
            id={item.id}
            index={index}
            title={deductor?.name ?? 'Unknown deductor'}
            subtitle={deductor?.designation}
            employeeId={item.deductor_id ?? undefined}
            avatarUrl={deductor?.avatar_url}
            showAvatar
            body={item.text}
            isMenuOpen={isMenuOpen}
            onMenuOpen={canWrite ? onMenuOpen : undefined}
            dateLabel={formatShortDate(item.timestamp)}
            statusLabel={`-${Math.abs(item.points)} points`}
        />
    );
});
