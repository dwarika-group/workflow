import { memo } from 'react';
import dayjs from 'utils/dayjs';
import { TIMEZONE } from 'config/env';
import { ContentCard, FREQUENCY_LABEL } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { BroadcastItemProps } from './BroadcastItem.types';

export default memo(function BroadcastItem({ record, isMenuOpen, index, onMenuOpen }: BroadcastItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const { broadcast } = record;
    const employee = getEmployeeById(record.employee_id);
    const recipientCount = broadcast.recipient_ids.length;

    const dateLabel =
        broadcast.is_scheduled && !broadcast.scheduled_at
            ? 'Sending soon'
            : dayjs(broadcast.executed_at ?? broadcast.scheduled_at ?? broadcast.created_at).format(
                  'ddd MMM D, YYYY [at] HH:mm',
              );

    const recipientLabel =
        recipientCount === 0 ? 'Everyone' : `${recipientCount} ${recipientCount === 1 ? 'recipient' : 'recipients'}`;
    const frequencyLabel = broadcast.frequency ? FREQUENCY_LABEL[broadcast.frequency] : undefined;

    return (
        <ContentCard
            id={record.id}
            index={index}
            leading={{ kind: 'employee', employeeId: record.employee_id, avatarUrl: employee?.avatar_url }}
            primaryText={employee?.name ?? ''}
            secondaryText={employee?.designation}
            body={broadcast.message}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            leftChip={{ label: dateLabel, tooltip: TIMEZONE }}
            rightChip={
                frequencyLabel ? [{ label: frequencyLabel }, { label: recipientLabel }] : { label: recipientLabel }
            }
        />
    );
});
