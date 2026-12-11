import { Box, useMediaQuery, useTheme } from '@mui/material';
import { ContentCard } from 'components';
import { VirtualizedGrid } from 'layouts';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { EMPLOYEE_ITEM_GRID_MIN } from 'features/employees/record/Main/EmployeeItemRecord.model';
import { APP_SPACING } from 'config/theme';
import { DESKTOP_BREAKPOINT, TOUCH_DEVICE_MEDIA_QUERY, useIsDesktop } from 'hooks/useResponsive';
import type { LeaderboardEntry } from '../service/LeaderboardService';

const scoreFormat = new Intl.NumberFormat('en-IN');

export function LeaderboardView({ entries }: { entries: LeaderboardEntry[] }) {
    const { getEmployeeById } = useEmployeeContext();
    const isDesktop = useIsDesktop();
    const isTouchDevice = useMediaQuery(TOUCH_DEVICE_MEDIA_QUERY);
    const showPodium = isDesktop && !isTouchDevice;
    const desktopWidth = useTheme().breakpoints.values[DESKTOP_BREAKPOINT];
    const renderCard = (entry: LeaderboardEntry, index: number, podium = false) => {
        const employee = getEmployeeById(entry.employee_id);
        return (
            <ContentCard
                key={entry.employee_id}
                id={entry.employee_id}
                index={index}
                width={podium ? 'auto' : 'constrained'}
                contentLayout={podium ? 'column' : undefined}
                contentSx={
                    podium
                        ? {
                              p: { xs: 0.75, sm: 2 },
                              '&:last-child': { pb: { xs: 0.75, sm: 2 } },
                          }
                        : undefined
                }
                sx={podium ? { pt: index === 0 ? 3 : 1 } : undefined}
                height="auto"
                leading={{ kind: 'employee', employeeId: entry.employee_id, avatarUrl: employee?.avatar_url }}
                primaryText={employee?.name ?? 'Unknown employee'}
                secondaryText={employee?.designation}
                leftChip={{ label: `#${entry.rank}` }}
                rightChip={{ label: scoreFormat.format(entry.rankScore) }}
            />
        );
    };
    const gap = APP_SPACING.sm * 8;
    const fourColumnWidth = 4 * EMPLOYEE_ITEM_GRID_MIN + 5 * gap;
    const threeColumnWidth = 3 * EMPLOYEE_ITEM_GRID_MIN + 4 * gap;
    const podium = showPodium ? (
        <Box sx={{ containerType: 'inline-size', containerName: 'leaderboard', width: '100%' }}>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    alignItems: 'end',
                    width: '100%',
                    [`@container leaderboard (min-width: ${fourColumnWidth}px)`]: { maxWidth: threeColumnWidth },
                    boxSizing: 'border-box',
                    mx: 'auto',
                    gap: { xs: APP_SPACING.xs, sm: APP_SPACING.sm },
                    px: { xs: APP_SPACING.xs, sm: APP_SPACING.sm },
                    pt: { xs: APP_SPACING.xs, sm: APP_SPACING.sm },
                }}
            >
                {[1, 0, 2].map((index) => {
                    const entry = entries[index];
                    return entry ? renderCard(entry, index, true) : <Box key={index} />;
                })}
            </Box>
        </Box>
    ) : undefined;
    if (showPodium && entries.length <= 3) return podium;
    const listOffset = showPodium ? 3 : 0;
    return (
        <VirtualizedGrid
            header={podium}
            items={entries.slice(listOffset)}
            minItemWidth={showPodium ? EMPLOYEE_ITEM_GRID_MIN : desktopWidth}
            getKey={(entry) => entry.employee_id}
            renderItem={(entry, index) => renderCard(entry, index + listOffset)}
        />
    );
}
