import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremiumTwoTone';
import { Stack } from '@mui/material';
import { ContentCard } from 'components';
import { APP_SPACING } from 'config/theme';
import type { LeaderboardEntry } from '../service/LeaderboardService';

export function LeaderboardView({ entries }: { entries: LeaderboardEntry[] }) {
    return (
        <Stack spacing={APP_SPACING} sx={{ p: APP_SPACING }}>
            {entries.map((entry, index) => (
                <ContentCard
                    key={entry.employee_id}
                    id={entry.employee_id}
                    index={index}
                    width="auto"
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
            ))}
        </Stack>
    );
}
