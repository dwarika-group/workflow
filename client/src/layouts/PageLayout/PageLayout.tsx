import type { ReactNode } from 'react';
import {
    Badge,
    BottomNavigation,
    BottomNavigationAction,
    Box,
    Fab,
    Paper,
    Tooltip,
    Typography,
    Zoom,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { TOUCH_DEVICE_MEDIA_QUERY } from 'hooks/useResponsive';
import AddIcon from '@mui/icons-material/AddTwoTone';
import type { FabConfig, NavConfig, PlaceholderConfig } from 'providers/LayoutProvider/LayoutProvider.types';
import { useFabBottom, useFabScroll, useInfiniteScroll, useLongPressHandlers } from './PageLayout.viewmodel';
import {
    NAVIGATION_SAFE_AREA_INSET,
    BOTTOM_NAV_PADDING_MOBILE,
    BOTTOM_NAV_BORDER_WIDTH,
    EXTRA_MOBILE_NAVIGATION_INSET,
    FAB_GAP,
    FAB_GAP_MOBILE,
} from 'providers/LayoutProvider/LayoutProvider.model';
import { useNavigationContext } from 'routes/NavigationContext';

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

const imageContainerSx = {
    width: 300,
    height: 'clamp(60px, 22vh, 150px)',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    '& img, & svg': {
        width: 'auto',
        height: 'auto',
        maxWidth: '100%',
        maxHeight: '100%',
        display: 'block',
    },
    '& img': { objectFit: 'contain' },
} as const;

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
    const fabBottom = useFabBottom(!!nav, fab?.bottom);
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
                <Box
                    sx={{
                        flex: 1,
                        minHeight: 0,
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        alignItems: 'center',
                        p: 4,
                        gap: 3,
                    }}
                >
                    {placeholder!.vector && <Box sx={imageContainerSx}>{placeholder!.vector}</Box>}
                    <Box
                        sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 1,
                        }}
                    >
                        <Typography variant="h6">{placeholder!.title}</Typography>
                        <Typography variant="body2" sx={{ opacity: 0.75 }}>
                            {placeholder!.canWrite
                                ? placeholder!.writeModeDescription
                                : placeholder!.readModeDescription}
                        </Typography>
                    </Box>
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
                        pb: NAVIGATION_SAFE_AREA_INSET,
                        [TOUCH_DEVICE_MEDIA_QUERY]: {
                            pb: `max(${BOTTOM_NAV_PADDING_MOBILE}px, ${NAVIGATION_SAFE_AREA_INSET})`,
                        },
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
                                bottom: {
                                    xs: `calc(${fabBottom}px + ${nav ? EXTRA_MOBILE_NAVIGATION_INSET : NAVIGATION_SAFE_AREA_INSET})`,
                                    md: `calc(${fabBottom}px + ${NAVIGATION_SAFE_AREA_INSET})`,
                                },
                                right: { xs: FAB_GAP_MOBILE, sm: FAB_GAP },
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
