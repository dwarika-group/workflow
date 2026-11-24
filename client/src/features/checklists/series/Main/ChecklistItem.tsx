import { memo, type ReactElement } from 'react';
import type { ChecklistItemProps } from './ChecklistItem.types';
import { processTime } from 'features/checklists/utility/functions';
import { formatShortDate, FREQUENCY_LABEL, PRIORITY_LABEL } from 'components';
import { ContentCard } from 'components';
import type { ContentCardChip } from 'components';
import { EmployeeTooltip } from 'components/EmployeeTooltip/EmployeeTooltip';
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
    const personTooltip = person
        ? (child: ReactElement) => (
              <EmployeeTooltip employees={[person]} placement="bottom-start" enterDelay={300}>
                  {child}
              </EmployeeTooltip>
          )
        : undefined;
    const isDone = item.kind === 'delegated' ? item.verified_at != null : item.completed_at != null;
    const priorityColor: 'warning' | 'error' | undefined =
        item.priority === 'HIGH' ? 'error' : item.priority === 'MEDIUM' ? 'warning' : undefined;
    const timeChip: ContentCardChip = {
        label: isDone ? formatShortDate(item.planned_at) : processTime(item.planned_at),
        tooltip: isDone ? undefined : formatShortDate(item.planned_at),
        color: priorityColor,
    };
    const priorityChip: ContentCardChip = {
        tooltip: `${PRIORITY_LABEL[item.priority]} priority task`,
        color: priorityColor,
    };

    if (item.kind === 'repeating') {
        return (
            <ContentCard
                id={item.id}
                index={index}
                leading={{
                    kind: 'checkbox',
                    checked: isDone,
                    onChange: () => onCheckAction(item.id),
                    tooltip: isDone ? 'Completed' : 'Complete',
                    disabled: isDisabled || isDone,
                }}
                primaryText={item.name}
                secondaryText="Self assigned"
                secondaryTooltip={personTooltip}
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
    const captionText = isSelfAssigned ? 'Self assigned' : (person?.name ?? '');
    const checkboxChecked = item.verified_at != null;
    const checkboxIndeterminate = item.completed_at != null && item.verified_at == null;
    const hasMenuOptions = isSelfAssigned || isDelegated;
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
            leading={{
                kind: 'checkbox',
                checked: checkboxChecked,
                indeterminate: checkboxIndeterminate,
                onChange: () => onCheckAction(item.id),
                tooltip: checkboxTooltip,
                disabled: isDisabled || isDone,
            }}
            primaryText={item.name}
            secondaryText={captionText}
            secondaryTooltip={personTooltip}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={isDisabled || !hasMenuOptions || isDone}
            leftChip={timeChip}
            rightChip={{ ...priorityChip, label: 'Once' }}
        />
    );
});
