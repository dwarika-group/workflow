import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremiumTwoTone';
import { ContentCard } from 'components';
import { VirtualizedGrid } from 'layouts';
import { PERFORMANCE_CARD_GRID_MIN } from 'features/performance/shared/PerformanceGrid.model';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function LeaderboardView({ entries }: { entries: LeaderboardEntry[] }) {
    return (
        <VirtualizedGrid
            items={entries}
            minItemWidth={PERFORMANCE_CARD_GRID_MIN}
            getKey={(entry) => entry.employee_id}
            renderItem={(entry, index) => (
                <ContentCard
                    key={entry.employee_id}
                    id={entry.employee_id}
                    index={index}
                    height="auto"
                    leading={{
                        kind: 'employee',
                        employeeId: entry.employee_id,
                        avatarUrl: entry.avatar_url ?? undefined,
                    }}
                    primaryText={entry.name}
                    secondaryText={entry.designation}
                    leftChip={{ label: `#${entry.rank}` }}
                    rightChip={{
                        label: String(entry.points),
                        badge:
                            entry.rank === 1
                                ? {
                                      content: <WorkspacePremiumIcon sx={{ fontSize: 14 }} />,
                                      color: 'warning',
                                      label: 'First place',
                                  }
                                : undefined,
                    }}
                />
            )}
        />
    );
}
