import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Badge, Box, Button, LinearProgress, Paper, Snackbar, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import { TooltipButton } from 'components';
import { keyframes } from '@mui/system';
import { fadeUp, fadeDown } from 'config/theme';
import { DESKTOP_BREAKPOINT, useIsDesktop } from 'hooks/useResponsive';
import {
    NAVIGATION_SAFE_AREA_INSET,
    BOTTOM_NAV_HEIGHT,
    BOTTOM_NAV_BORDER_WIDTH,
    BOTTOM_NAV_PADDING_MOBILE,
    DESKTOP_TOAST_HEIGHT,
    EXTRA_MOBILE_NAVIGATION_INSET,
    FAB_GAP,
    FAB_GAP_MOBILE,
    MOBILE_TOAST_HEIGHT,
} from 'providers/LayoutProvider/LayoutProvider.model';
import {
    DESKTOP_TOAST_WIDTH,
    getToastChannels,
    toastClearance,
    TOAST_DELAY_MS,
    TOAST_EXIT_MS,
    TOAST_SCROLL_MIN_SECONDS,
    TOAST_SCROLL_PX_PER_SECOND,
} from './ToastStack.model';
import type { QueueItem, ToastStackProps } from './ToastStack.types';

function CountdownBar({ enqueuedAt }: { enqueuedAt: number }) {
    const calc = useCallback(() => Math.min(100, ((Date.now() - enqueuedAt) / TOAST_DELAY_MS) * 100), [enqueuedAt]);
    const [value, setValue] = useState(calc);

    useEffect(() => {
        const id = setInterval(() => setValue(calc()), 250);
        return () => clearInterval(id);
    }, [calc]);

    return (
        <LinearProgress
            variant="determinate"
            value={value}
            sx={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 3 }}
        />
    );
}

const scrollText = keyframes`
    0%, 15% { transform: translateX(0); }
    85%, 100% { transform: translateX(var(--toast-scroll-distance)); }
`;

function ToastMessage({ message }: { message: string }) {
    const isDesktop = useIsDesktop();
    const boxRef = useRef<HTMLSpanElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);

    useLayoutEffect(() => {
        const box = boxRef.current;
        const text = textRef.current;
        if (!box || !text) return;
        const measure = () => {
            const overflow = isDesktop ? Math.max(0, text.scrollWidth - box.clientWidth) : 0;
            box.toggleAttribute('data-scrolling', overflow > 0);
            box.style.setProperty('--toast-scroll-distance', `${-overflow}px`);
            box.style.setProperty(
                '--toast-scroll-duration',
                `${Math.max(TOAST_SCROLL_MIN_SECONDS, overflow / TOAST_SCROLL_PX_PER_SECOND / 0.7)}s`,
            );
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        return () => observer.disconnect();
    }, [isDesktop, message]);

    return (
        <Typography
            ref={boxRef}
            variant="body2"
            sx={{
                flex: 1,
                minWidth: { md: 0 },
                overflow: { md: 'hidden' },
                whiteSpace: { md: 'nowrap' },
                '&[data-scrolling] > span': {
                    animation: `${scrollText} var(--toast-scroll-duration) ease-in-out infinite alternate`,
                },
            }}
        >
            <Box component="span" ref={textRef} sx={{ display: { md: 'inline-block' } }}>
                {message}
            </Box>
        </Typography>
    );
}

function ToastCard({ item, onStartExit }: { item: QueueItem; onStartExit: ToastStackProps['onStartExit'] }) {
    return (
        <Paper
            data-ignore-device-activity={item.ignoreDeviceActivity || undefined}
            elevation={4}
            sx={{
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: 2,
                py: 1.25,
                width: { xs: '100%', md: DESKTOP_TOAST_WIDTH },
                minWidth: { xs: 'auto', md: DESKTOP_TOAST_WIDTH },
                boxShadow: 6,
                borderRadius: 1,
            }}
        >
            <ToastMessage message={item.message} />
            {item.undo && (
                <Button size="small" color="secondary" onClick={() => onStartExit(item.key, 'undo')}>
                    {item.undoLabel ?? 'Undo'}
                </Button>
            )}
            <TooltipButton
                label="Dismiss"
                size="small"
                color="inherit"
                aria-label="dismiss"
                onClick={() => onStartExit(item.key, 'dismiss')}
            >
                <CloseIcon fontSize="small" />
            </TooltipButton>
            {item.showProgress !== false && item.enqueuedAt !== undefined && (
                <CountdownBar enqueuedAt={item.enqueuedAt} />
            )}
        </Paper>
    );
}

export function ToastStack({ queue, exitingKeys, onStartExit }: ToastStackProps) {
    const [undo, messages] = getToastChannels(queue);

    return (
        <>
            {[undo, messages].map((channel, index) => {
                const item = channel[0];
                if (!item) return null;
                const pendingCount = channel.length - 1;
                const isExiting = exitingKeys.has(item.key);
                const animation = `${isExiting ? fadeDown : fadeUp} ${TOAST_EXIT_MS}ms ease${isExiting ? ' forwards' : ''}`;
                const mobileOffset = index === 0 ? 0 : toastClearance(undo.length, MOBILE_TOAST_HEIGHT);
                const desktopOffset = index === 0 ? 0 : toastClearance(undo.length, DESKTOP_TOAST_HEIGHT);
                return (
                    <Snackbar
                        key={item.key}
                        open
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                        sx={{
                            zIndex: (theme) => ({
                                xs: theme.zIndex.modal - 1,
                                [DESKTOP_BREAKPOINT]: theme.zIndex.snackbar + 2,
                            }),
                            transition: `bottom ${TOAST_EXIT_MS}ms ease`,
                            left: { xs: FAB_GAP_MOBILE, md: FAB_GAP },
                            right: { xs: FAB_GAP_MOBILE, md: 'auto' },
                            bottom: {
                                xs: `calc(${BOTTOM_NAV_HEIGHT + BOTTOM_NAV_BORDER_WIDTH + BOTTOM_NAV_PADDING_MOBILE + FAB_GAP_MOBILE + mobileOffset}px + ${EXTRA_MOBILE_NAVIGATION_INSET}) !important`,
                                md: `calc(${FAB_GAP + desktopOffset}px + ${NAVIGATION_SAFE_AREA_INSET}) !important`,
                            },
                        }}
                    >
                        <Badge
                            component="div"
                            badgeContent={pendingCount}
                            max={99}
                            color="primary"
                            sx={{ animation, display: 'flex', width: { xs: '100%', md: 'auto' } }}
                            slotProps={{
                                badge: {
                                    sx: {
                                        pointerEvents: 'none',
                                        translate: { xs: `min(0px, calc(${FAB_GAP_MOBILE}px - 50%)) 0`, md: 'none' },
                                    },
                                    role: 'img',
                                    'aria-hidden': pendingCount === 0,
                                    'aria-label': `${pendingCount} pending ${pendingCount === 1 ? 'toast' : 'toasts'}`,
                                },
                            }}
                        >
                            <ToastCard item={item} onStartExit={onStartExit} />
                        </Badge>
                    </Snackbar>
                );
            })}
        </>
    );
}
