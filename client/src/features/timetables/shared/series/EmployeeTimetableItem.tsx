import { memo } from 'react';
import { formatShortDate } from 'components';
import { STATUS_LABEL } from 'features/timetables/shared/utility/statusOptions';
import { TimetableItem } from './TimetableItem';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { ClosureItem, LeaveItem } from '../utility/types';
import type { TimetableItemProps } from './TimetableItem.types';
import { UNKNOWN_TIMETABLE_EMPLOYEE } from '../utility/timetableSearch';

type EmployeeTimetableItemProps = Pick<TimetableItemProps, 'isMenuOpen' | 'disabled' | 'index' | 'onMenuOpen'> & {
    item: ClosureItem | LeaveItem;
};

export const EmployeeTimetableItem = memo(function EmployeeTimetableItem({
    item,
    isMenuOpen,
    disabled,
    index,
    onMenuOpen,
}: EmployeeTimetableItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const employee = item.employee_id ? getEmployeeById(item.employee_id) : undefined;

    return (
        <TimetableItem
            id={item.id}
            title={employee?.name ?? item.employee_id ?? UNKNOWN_TIMETABLE_EMPLOYEE}
            subtitle={employee?.designation}
            body={item.note}
            employeeId={item.employee_id ?? undefined}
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
