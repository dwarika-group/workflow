import { createElement, memo } from 'react';
import { formatStorageBytes } from '@shared/storage-limits';
import { ContentCard, formatShortDate } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { isSharedStorageFile, storageStatusLabel } from 'features/storage/layout/Main/StorageLayout.model';
import { storageMimeIcon } from './StorageItem.model';
import type { StorageItemProps } from './StorageItem.types';

export default memo(function StorageItem({ record, isMenuOpen, index, pending, onMenuOpen }: StorageItemProps) {
    const { getEmployeeById } = useEmployeeContext();
    const icon = createElement(storageMimeIcon(record.mime), { fontSize: 'small' });
    const shared = isSharedStorageFile(record);
    const suspended = shared && record.suspended;
    const owner = shared ? getEmployeeById(record.employee_id) : undefined;

    return (
        <ContentCard
            id={record.id}
            index={index}
            leading={{ kind: 'avatar', icon }}
            primaryText={record.name}
            secondaryText={shared ? (owner?.name ?? '') : formatStorageBytes(record.size)}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            menuDisabled={!!pending || record.id.startsWith('temp_') || suspended}
            leftChip={{ label: formatShortDate(record.created_at) }}
            rightChip={{ label: storageStatusLabel(record) }}
            sx={suspended ? { bgcolor: 'action.disabledBackground', color: 'text.disabled' } : undefined}
        />
    );
});
