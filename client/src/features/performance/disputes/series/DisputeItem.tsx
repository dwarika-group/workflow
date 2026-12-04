import { memo } from 'react';
import InfoIcon from '@mui/icons-material/InfoTwoTone';
import { ContentCard, formatShortDate } from 'components';
import type { DisputeItemProps } from './DisputeItem.types';

export const DisputeItem = memo(function DisputeItem({ item, index }: DisputeItemProps) {
    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'avatar', icon: <InfoIcon fontSize="small" /> }}
            primaryText={item.source}
            secondaryText={
                item.serial_number == null || item.step_number == null
                    ? item.name
                    : `#${item.serial_number} — Step ${item.step_number}: ${item.name}`
            }
            leftChip={{ label: formatShortDate(item.planned_at) }}
            rightChip={{ label: item.status === 'DELAYED' ? 'Delayed' : 'Pending' }}
        />
    );
});
