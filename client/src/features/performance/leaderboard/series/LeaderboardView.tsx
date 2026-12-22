import { useLayoutEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { ContentCard } from 'components';
import { VirtualizedGrid } from 'layouts';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { EMPLOYEE_ITEM_GRID_MIN } from 'features/employees/record/Main/EmployeeItemRecord.model';
import { APP_SPACING, SPACING_UNIT_PX } from 'config/theme';
import { useIsCompactScreen } from 'hooks/useResponsive';
import { getMasonryColumnCount } from 'layouts/grid.model';
import type { LeaderboardEntry } from '../service/LeaderboardService';

const scoreFormat = new Intl.NumberFormat('en-IN');

export function LeaderboardView({
    entries,
    hasNextPage,
    onLoadMore,
}: {
    entries: LeaderboardEntry[];
    hasNextPage: boolean;
    onLoadMore: () => Promise<void>;
}) {
    const { getEmployeeById } = useEmployeeContext();
    const isCompact = useIsCompactScreen();
    const containerRef = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry && entry.contentRect.width > 0) setWidth(entry.contentRect.width);
        });
        observer.observe(container);
        return () => observer.disconnect();
    }, []);
    const gapPx = APP_SPACING.sm * SPACING_UNIT_PX;
    const showPodium =
        getMasonryColumnCount(width - 2 * gapPx, gapPx, EMPLOYEE_ITEM_GRID_MIN, isCompact) >= 2 && entries.length > 0;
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
    const fourColumnWidth = 4 * EMPLOYEE_ITEM_GRID_MIN + 5 * gapPx;
    const threeColumnWidth = 3 * EMPLOYEE_ITEM_GRID_MIN + 4 * gapPx;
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
    const listOffset = showPodium ? 3 : 0;
    return (
        <Box ref={containerRef} sx={{ height: '100%', width: '100%' }}>
            {showPodium && entries.length <= 3 && !hasNextPage ? (
                podium
            ) : (
                <VirtualizedGrid
                    header={podium}
                    items={entries.slice(listOffset)}
                    minItemWidth={EMPLOYEE_ITEM_GRID_MIN}
                    getKey={(entry) => entry.employee_id}
                    renderItem={(entry, index) => renderCard(entry, index + listOffset)}
                    hasNextPage={hasNextPage}
                    onLoadMore={onLoadMore}
                />
            )}
        </Box>
    );
}
