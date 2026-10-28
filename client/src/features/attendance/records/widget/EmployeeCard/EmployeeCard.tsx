import { memo, useState } from 'react';
import { OptionMenu } from 'components';
import { DEPARTMENTS } from 'providers/EmployeeProvider';
import type { Department } from 'providers/EmployeeProvider';
import { ContentCard } from 'components';
import type { EmployeeCardProps } from './EmployeeCard.types';
import { MENU_ITEMS } from './EmployeeCard.model';

export const EmployeeCard = memo(function EmployeeCard({
    employee,
    monthLabel,
    onDownload,
    disabled,
    index,
}: EmployeeCardProps) {
    const dept = employee.department ?? '';
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);

    return (
        <>
            <ContentCard
                id={employee.id}
                index={index}
                width="auto"
                height="auto"
                sx={{ width: '100%', maxWidth: '100%' }}
                leading={{ kind: 'avatar', avatarUrl: employee.avatar_url }}
                primaryText={employee.name}
                secondaryText={employee.designation ?? '—'}
                isMenuOpen={!!anchor}
                onMenuOpen={(_, target) => setAnchor(target)}
                menuDisabled={disabled}
                leftChip={dept ? { label: DEPARTMENTS[dept as Department] ?? dept } : undefined}
                rightChip={{ label: monthLabel }}
            />
            <OptionMenu
                anchor={anchor}
                setAnchor={setAnchor}
                items={MENU_ITEMS}
                onClick={(item) => {
                    setAnchor(null);
                    if (item.id === 'download') onDownload();
                }}
            />
        </>
    );
});
