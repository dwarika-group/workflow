import { memo } from 'react';
import { formatShortDate } from 'components';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { TimetableItem } from 'features/timetables/shared/series';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { LeaveItemProps } from './LeaveItem.types';

export const LeaveItem = memo(function LeaveItem({ item, isMenuOpen, disabled, index, onMenuOpen }: LeaveItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const employee = getEmployeeById(item.employee_id);

    return (
        <TimetableItem
            id={item.id}
            title={employee?.name ?? ''}
            subtitle={employee?.designation}
            body={item.note}
            employeeId={item.employee_id}
            avatarUrl={employee?.avatar_url}
            showAvatar
            dateLabel={formatShortDate(item.date)}
            statusLabel={STATUS_LABEL[item.status]}
            isMenuOpen={isMenuOpen}
            disabled={disabled}
            index={index}
            onMenuOpen={onMenuOpen}
        />
    );
});
