import { memo } from 'react';
import RouterIcon from '@mui/icons-material/RouterTwoTone';
import type { DeviceItemProps } from './DeviceItem.types';
import { formatShortDate } from 'components';
import { ContentCard } from 'components';
import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { findCountryForTimezone } from 'features/attendance/devices/dialog/Device';
import { countryChip } from './DeviceItem.model';

export default memo(function DeviceItem({ item, isMenuOpen, index, pending, onMenuOpen }: DeviceItemProps) {
    const dateLabel = item.created_at ? formatShortDate(item.created_at) : '—';
    const hasMenuOptions = !isTempDeviceId(item.id);
    const country = findCountryForTimezone(item.timezone);

    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'avatar', icon: <RouterIcon fontSize="small" /> }}
            primaryText={item.name}
            secondaryText={item.mac_address || '—'}
            secondaryTooltip={item.serial_number || '—'}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={!hasMenuOptions || !!pending}
            leftChip={{ label: dateLabel }}
            rightChip={country ? countryChip(country.name) : undefined}
        />
    );
});
