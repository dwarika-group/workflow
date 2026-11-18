import { memo } from 'react';
import { ContentCard } from 'components';
import type { EmployeeItemProps } from './EmployeeItem.types';

export default memo(function EmployeeItem({ item, isMenuOpen, index, onMenuOpen }: EmployeeItemProps) {
    const permCount = item.permissions.length;
    const permLabel = `Has ${permCount} permission${permCount !== 1 ? 's' : ''}`;

    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'employee', employeeId: item.id, avatarUrl: item.avatar_url }}
            primaryText={item.name}
            secondaryText={item.designation ?? '—'}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            leftChip={item.department ? { label: item.department } : undefined}
            rightChip={{ label: permLabel }}
        />
    );
});
