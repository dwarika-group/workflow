import { memo } from 'react';
import FactCheckIcon from '@mui/icons-material/FactCheckTwoTone';
import ChainlistsIcon from '@mui/icons-material/SchemaTwoTone';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { ContentCard, formatShortDate } from 'components';
import type { DisputeItemProps } from './DisputeItem.types';

export const DisputeItem = memo(function DisputeItem({ item, index }: DisputeItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const checklist = item.source.startsWith('Checklists/');
    const doer = item.doer_id ? getEmployeeById(item.doer_id) : undefined;
    const Icon = checklist ? FactCheckIcon : ChainlistsIcon;
    const source = checklist ? `${item.source}/${doer?.name ?? 'Unknown employee'}` : item.source;
    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'avatar', icon: <Icon fontSize="small" /> }}
            primaryText={source}
            secondaryText={
                item.serial_number == null || item.step_number == null
                    ? item.name
                    : `#${item.serial_number}/Step ${item.step_number}: ${item.name}`
            }
            leftChip={{ label: formatShortDate(item.planned_at) }}
            rightChip={{ label: item.status[0] + item.status.slice(1).toLowerCase() }}
        />
    );
});
