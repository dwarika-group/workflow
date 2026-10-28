import { memo } from 'react';
import { DEPARTMENTS } from 'providers/EmployeeProvider';
import { ContentCard } from 'components';
import type { EmployeeItemProps } from './EmployeeItem.types';

export default memo(function EmployeeItem({ item, isMenuOpen, index, onMenuOpen }: EmployeeItemProps) {
    const permCount = item.permissions.length;
    const permLabel = `Has ${permCount} permission${permCount !== 1 ? 's' : ''}`;

    return (
        <ContentCard
            id={item.id}
            index={index}
            leading={{ kind: 'avatar', avatarUrl: item.avatar_url }}
            primaryText={item.name}
            secondaryText={item.designation ?? '—'}
            isMenuOpen={isMenuOpen}
            onMenuOpen={onMenuOpen}
            leftChip={item.department ? { label: DEPARTMENTS[item.department] } : undefined}
            rightChip={{ label: permLabel }}
        />
    );
});
