import { memo } from 'react';
import RepeatIcon from '@mui/icons-material/RepeatTwoTone';
import { formatShortDate, FREQUENCY_LABEL } from 'components';
import { ContentCard } from 'components';
import type { RepeatingItemProps } from './RepeatingItem.types';

export default memo(function RepeatingItem({
    record,
    isMenuOpen,
    menuDisabled,
    index,
    onMenuOpen,
}: RepeatingItemProps) {
    return (
        <ContentCard
            id={record.id}
            index={index}
            leading={{ kind: 'avatar', icon: <RepeatIcon fontSize="small" /> }}
            primaryText={record.name}
            secondaryText={record.project.name}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={menuDisabled}
            leftChip={{ label: formatShortDate(record.starts_at) }}
            rightChip={{ label: FREQUENCY_LABEL[record.frequency] ?? record.frequency }}
            chipBg="searchBar.background"
        />
    );
});
