import type { ReactNode } from 'react';
import { Badge, BottomNavigation, BottomNavigationAction, Box, Fab, Paper, Tooltip, Zoom } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { DESKTOP_BREAKPOINT } from 'hooks/useResponsive';
import AddIcon from '@mui/icons-material/AddTwoTone';
import type { FabConfig, NavConfig, PlaceholderConfig } from 'providers/LayoutProvider/LayoutProvider.types';
import { useFabLift, useFabScroll, useInfiniteScroll, useLongPressHandlers } from './PageLayout.viewmodel';
import {
    NAVIGATION_SAFE_AREA_INSET,
    BOTTOM_NAV_BORDER_WIDTH,
    BOTTOM_NAV_INSET,
    BOTTOM_NAV_OFFSET,
    FAB_GAP,
    FAB_GAP_MOBILE,
} from 'providers/LayoutProvider/LayoutProvider.model';
import { useNavigationContext } from 'routes/NavigationContext';
import { PagePlaceholder } from './PagePlaceholder';

interface PageLayoutProps {
    children?: ReactNode;
    pt?: number;
    pb?: number;
    overlay?: ReactNode;
    placeholder?: PlaceholderConfig;
    fab?: FabConfig;
    nav?: NavConfig;
    hasNextPage?: boolean;
    onLoadMore?: () => Promise<void> | void;
    disableScroll?: boolean;
}

export function PageLayout({
    children,
    overlay,
    placeholder,
    fab,
    nav,
    hasNextPage,
    onLoadMore,
    disableScroll,
}: PageLayoutProps) {
    const theme = useTheme();
    const transitionDuration = {
        enter: theme.transitions.duration.enteringScreen,
        exit: theme.transitions.duration.leavingScreen,
    };

    const { page } = useNavigationContext();
    const showPlaceholder = placeholder?.show === true;
    const fabEnabled = (fab?.show ?? true) && !!fab;

    const { fabVisible, handleScroll } = useFabScroll(`${page}:${nav?.value}`);
    const sentinelRef = useInfiniteScroll(onLoadMore, hasNextPage, disableScroll);
    const { longPress, consumeLongPress } = useLongPressHandlers();
    const fabLift = useFabLift();
    const { sx: fabLongPressSx, ...fabLongPressHandlers } = longPress('fab', fab?.onLongPress) ?? {};

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                overflow: 'hidden',
                position: 'relative',
                pb: nav ? 0 : NAVIGATION_SAFE_AREA_INSET,
            }}
        >
            {showPlaceholder && (
                <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex' }}>
                    <PagePlaceholder
                        vector={placeholder!.vector}
                        title={placeholder!.title}
                        description={
                            placeholder!.canWrite ? placeholder!.writeModeDescription : placeholder!.readModeDescription
                        }
                    />
                </Box>
            )}
            <Box
                sx={{
                    display: showPlaceholder ? 'none' : 'block',
                    flex: 1,
                    ...(disableScroll
                        ? { minHeight: 0, overflow: 'hidden' }
                        : { overflowY: 'auto', overflowX: 'hidden' }),
                }}
                onScroll={disableScroll ? undefined : handleScroll}
            >
                {children}
                {!disableScroll && onLoadMore ? <div ref={sentinelRef} /> : null}
            </Box>
            {nav && (
                <Paper
                    square
                    elevation={0}
                    sx={{
                        flexShrink: 0,
                        borderTop: `${BOTTOM_NAV_BORDER_WIDTH}px solid ${theme.palette.divider}`,
                        bgcolor: 'background.paper',
                        pb: BOTTOM_NAV_INSET,
                    }}
                >
                    <BottomNavigation showLabels value={nav.value} onChange={(_, v) => nav.onChange(v)}>
                        {nav.tabs
                            .filter((t) => !t.hidden)
                            .map((t) => (
                                <BottomNavigationAction
                                    key={t.id}
                                    value={t.id}
                                    label={t.label}
                                    disabled={t.disabled}
                                    icon={
                                        t.badge !== undefined ? (
                                            <Badge badgeContent={t.badge || null} color="primary">
                                                <t.icon />
                                            </Badge>
                                        ) : (
                                            <t.icon />
                                        )
                                    }
                                    {...longPress(t.label, t.onLongPress)}
                                />
                            ))}
                    </BottomNavigation>
                </Paper>
            )}
            {fab && (
                <Zoom in={fabEnabled && fabVisible} timeout={transitionDuration}>
                    <Tooltip title={fab.disabled ? '' : fab.tooltip} placement="left" disableTouchListener>
                        <Fab
                            color="primary"
                            aria-label={fab.tooltip.toLowerCase()}
                            disabled={fab.disabled}
                            onClick={() => {
                                if (consumeLongPress('fab')) return;
                                fab.onClick();
                            }}
                            {...fabLongPressHandlers}
                            sx={{
                                position: 'absolute',
                                bottom: `calc(${nav ? BOTTOM_NAV_OFFSET : NAVIGATION_SAFE_AREA_INSET} + ${fabLift}px)`,
                                right: { xs: FAB_GAP_MOBILE, [DESKTOP_BREAKPOINT]: FAB_GAP },
                                transition: 'bottom 0.2s ease',
                                ...fabLongPressSx,
                            }}
                        >
                            <AddIcon />
                        </Fab>
                    </Tooltip>
                </Zoom>
            )}
            {overlay}
        </Box>
    );
}
