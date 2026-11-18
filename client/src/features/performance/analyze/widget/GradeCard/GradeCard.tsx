import { memo } from 'react';
import { ContentCard } from 'components';
import type { GradeCardProps } from './GradeCard.types';

export const GradeCard = memo(function GradeCard({
    employee,
    grade,
    rangeLabel,
    startDate,
    endDate,
    index,
}: GradeCardProps) {
    return (
        <ContentCard
            id={employee.id}
            index={index}
            width="auto"
            height="auto"
            sx={{ width: '100%', maxWidth: '100%' }}
            leading={{ kind: 'employee', employeeId: employee.id, avatarUrl: employee.avatar_url }}
            primaryText={employee.name}
            secondaryText={employee.designation ?? '—'}
            trailingBadge={{ label: grade }}
            leftChip={{ label: rangeLabel }}
            rightChip={[{ label: startDate }, { label: endDate }]}
        />
    );
});
