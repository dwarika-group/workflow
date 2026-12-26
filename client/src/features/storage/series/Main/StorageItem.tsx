import { createElement, memo } from 'react';
import { formatStorageBytes } from '@shared/storage-limits';
import { ContentCard, formatShortDate } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { isReceivedStorageFile, storageStatusLabel } from 'features/storage/layout/Main/StorageLayout.model';
import { stepColorLabel } from 'utils/stepColors';
import { storageMimeIcon } from './StorageItem.model';
import type { StorageItemProps } from './StorageItem.types';

export default memo(function StorageItem({ record, isMenuOpen, index, pending, onMenuOpen }: StorageItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const icon = createElement(storageMimeIcon(record.mime, record.name), { fontSize: 'small' });
    const received = isReceivedStorageFile(record);
    const suspended = received && record.suspended;
    const owner = received ? getEmployeeById(record.employee_id) : undefined;

    return (
        <ContentCard
            id={record.id}
            index={index}
            leading={{
                kind: 'avatar',
                icon,
                color: received ? null : record.color,
                tooltip: received ? undefined : stepColorLabel(record.color),
            }}
            primaryText={record.name}
            secondaryText={formatStorageBytes(record.size)}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={!!pending || record.id.startsWith('temp_') || suspended}
            leftChip={{ label: formatShortDate(record.created_at) }}
            rightChip={{ label: storageStatusLabel(record), employees: owner ? [owner] : undefined }}
            sx={suspended ? { bgcolor: 'action.disabledBackground', color: 'text.disabled' } : undefined}
        />
    );
});
