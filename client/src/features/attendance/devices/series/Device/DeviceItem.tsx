import { memo } from 'react';
import RouterIcon from '@mui/icons-material/RouterTwoTone';
import type { DeviceItemProps } from './DeviceItem.types';
import { formatShortDate } from 'components';
import { ContentCard } from 'components';
import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import { findCountryForTimezone } from 'features/attendance/devices/dialog/Device';
import { deviceDescription, deviceStatusChip } from './DeviceItem.model';
import { useDevicePresence } from 'features/attendance/devices/useDevicePresence';

export default memo(function DeviceItem({ item, isMenuOpen, index, pending, onMenuOpen }: DeviceItemProps) {
    const dateLabel = item.created_at ? formatShortDate(item.created_at) : '—';
    const hasMenuOptions = !isTempDeviceId(item.id);
    const country = findCountryForTimezone(item.timezone);
    const presence = useDevicePresence(item.id, item.activity);

    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'avatar', icon: <RouterIcon fontSize="small" />, presence }}
            primaryText={item.name}
            secondaryText={deviceDescription(country?.name, item.timezone)}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={!hasMenuOptions || !!pending}
            leftChip={{ label: dateLabel }}
            rightChip={deviceStatusChip(item.status)}
        />
    );
});
