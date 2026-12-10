import { ContentCard } from 'components';
import { VirtualizedGrid } from 'layouts';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { PERFORMANCE_CARD_GRID_MIN } from 'features/performance/shared/PerformanceGrid.model';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function LeaderboardView({ entries }: { entries: LeaderboardEntry[] }) {
    const { getEmployeeById } = useEmployeeContext();
    return (
        <VirtualizedGrid
            items={entries}
            minItemWidth={PERFORMANCE_CARD_GRID_MIN}
            getKey={(entry) => entry.employee_id}
            renderItem={(entry, index) => {
                const employee = getEmployeeById(entry.employee_id);
                return (
                    <ContentCard
                        key={entry.employee_id}
                        id={entry.employee_id}
                        index={index}
                        height="auto"
                        leading={{
                            kind: 'employee',
                            employeeId: entry.employee_id,
                            avatarUrl: employee?.avatar_url ?? undefined,
                        }}
                        primaryText={employee?.name ?? ''}
                        secondaryText={employee?.designation}
                        leftChip={{ label: `#${entry.rank}` }}
                        rightChip={{ label: String(entry.rankScore) }}
                    />
                );
            }}
        />
    );
}
