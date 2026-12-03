import { memo } from 'react';
import type { ChecklistItemProps } from './ChecklistItem.types';
import { canWithdrawTask, processTime } from 'features/checklists/utility/functions';
import { formatShortDate, FREQUENCY_LABEL, PRIORITY_LABEL } from 'components';
import { ContentCard } from 'components';
import type { ContentCardChip } from 'components';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext } from 'providers/EmployeeProvider';

export default memo(function ChecklistItem({
    item,
    isDisabled,
    isMenuOpen,
    currentUserId,
    index,
    onCheckAction,
    onMenuOpen,
}: ChecklistItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const { user } = useAuthContext();
    const personId =
        item.kind === 'unplanned' ? item.assigner_id : item.kind === 'delegated' ? item.doer_id : currentUserId;
    const person = getEmployeeById(personId) ?? (user?.id === personId ? user : undefined);
    const employee = { kind: 'employee' as const, employeeId: personId, avatarUrl: person?.avatar_url };
    const isDone = item.kind === 'delegated' ? item.verified_at != null : item.completed_at != null;
    const priorityColor: 'warning' | 'error' | undefined =
        item.priority === 'HIGH' ? 'error' : item.priority === 'MEDIUM' ? 'warning' : undefined;
    const timeChip: ContentCardChip = {
        label: isDone ? formatShortDate(item.planned_at) : processTime(item.planned_at),
        tooltip: isDone ? undefined : formatShortDate(item.planned_at),
    };
    const priorityChip: ContentCardChip = {
        badge: priorityColor
            ? { content: '!', color: priorityColor, label: `${PRIORITY_LABEL[item.priority]} priority` }
            : undefined,
    };

    if (item.kind === 'repeating') {
        return (
            <ContentCard
                id={item.id}
                index={index}
                leading={employee}
                bodyCheckbox={{
                    kind: 'checkbox',
                    checked: isDone,
                    onChange: () => onCheckAction(item.id),
                    tooltip: isDone ? 'Completed' : 'Complete',
                    disabled: isDisabled || isDone,
                }}
                primaryText={person?.name ?? 'Self assigned'}
                secondaryText={person?.designation}
                body={item.name}
                bodySelectable
                isMenuOpen={isMenuOpen}
                onMenuOpen={onMenuOpen}
                menuDisabled={isDisabled}
                leftChip={timeChip}
                rightChip={{ ...priorityChip, label: FREQUENCY_LABEL[item.frequency] }}
            />
        );
    }

    const isSelfAssigned = item.kind === 'unplanned' && item.assigner_id === currentUserId;
    const isDelegated = item.kind === 'delegated';
    const checkboxChecked = item.verified_at != null;
    const checkboxIndeterminate = item.completed_at != null && item.verified_at == null;
    const hasMenuOptions = isDelegated || (isSelfAssigned && canWithdrawTask(item.planned_at));
    const checkboxTooltip = checkboxIndeterminate
        ? isDelegated
            ? 'Verify'
            : 'Verifying'
        : isDone
          ? 'Completed'
          : 'Complete';

    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={employee}
            bodyCheckbox={{
                kind: 'checkbox',
                checked: checkboxChecked,
                indeterminate: checkboxIndeterminate,
                onChange: () => onCheckAction(item.id),
                tooltip: checkboxTooltip,
                disabled: isDisabled || isDone,
            }}
            primaryText={person?.name ?? (isSelfAssigned ? 'Self assigned' : '')}
            secondaryText={person?.designation}
            body={item.name}
            bodySelectable
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={isDisabled || !hasMenuOptions || isDone}
            leftChip={timeChip}
            rightChip={{ ...priorityChip, label: 'Once' }}
        />
    );
});
