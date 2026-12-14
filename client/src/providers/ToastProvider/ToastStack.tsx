import { useCallback, useEffect, useState } from 'react';
import { Box, Button, LinearProgress, Paper, Snackbar, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import { TooltipButton } from 'components';
import { fadeUp, fadeDown } from 'config/theme';
import { DESKTOP_BREAKPOINT } from 'hooks/useResponsive';
import {
    ANDROID_NAVIGATION_INSET,
    BOTTOM_NAV_HEIGHT,
    BOTTOM_NAV_PADDING_MOBILE,
    DESKTOP_TOAST_HEIGHT,
    EXTRA_MOBILE_NAVIGATION_INSET,
    FAB_GAP,
    FAB_GAP_MOBILE,
    MOBILE_TOAST_HEIGHT,
} from 'providers/LayoutProvider/LayoutProvider.model';
import {
    MAX_STACK_LAYERS,
    TOAST_DELAY_MS,
    TOAST_EXIT_MS,
    TOAST_LAYER_HEIGHT,
    VISIBLE_TOASTS,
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

function ToastCard({
    item,
    isExiting = false,
    onStartExit,
}: {
    item: QueueItem;
    isExiting?: boolean;
    onStartExit?: ToastStackProps['onStartExit'];
}) {
    const animation = onStartExit
        ? `${isExiting ? fadeDown : fadeUp} ${TOAST_EXIT_MS}ms ease${isExiting ? ' forwards' : ''}`
        : undefined;

    return (
        <Paper
            data-ignore-device-activity={item.ignoreDeviceActivity || undefined}
            elevation={4}
            sx={{
                animation,
                position: 'relative',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                px: 2,
                py: 1.25,
                height: onStartExit ? 'auto' : '100%',
                width: { xs: '100%', md: 'auto' },
                minWidth: { xs: 'auto', md: 288 },
                boxShadow: 6,
                borderRadius: 1,
            }}
        >
            <Typography variant="body2" sx={{ flex: 1 }}>
                {item.message}
            </Typography>
            {item.undo && (
                <Button size="small" color="secondary" onClick={() => onStartExit?.(item.key, 'undo')}>
                    {item.undoLabel ?? 'Undo'}
                </Button>
            )}
            <TooltipButton
                label="Dismiss"
                size="small"
                color="inherit"
                aria-label="dismiss"
                onClick={() => onStartExit?.(item.key, 'dismiss')}
            >
                <CloseIcon fontSize="small" />
            </TooltipButton>
            {onStartExit && item.showProgress !== false && item.enqueuedAt !== undefined && (
                <CountdownBar enqueuedAt={item.enqueuedAt} />
            )}
        </Paper>
    );
}

export function ToastStack({ queue, exitingKeys, onStartExit }: ToastStackProps) {
    const overflow = queue.slice(VISIBLE_TOASTS, VISIBLE_TOASTS + MAX_STACK_LAYERS);

    return (
        <>
            {queue.slice(0, VISIBLE_TOASTS).map((item, index) => {
                const isExiting = exitingKeys.has(item.key);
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
                                xs: `calc(${BOTTOM_NAV_HEIGHT + BOTTOM_NAV_PADDING_MOBILE + FAB_GAP_MOBILE + index * MOBILE_TOAST_HEIGHT}px + ${EXTRA_MOBILE_NAVIGATION_INSET}) !important`,
                                md: `calc(${FAB_GAP + index * DESKTOP_TOAST_HEIGHT}px + ${ANDROID_NAVIGATION_INSET}) !important`,
                            },
                        }}
                    >
                        <Box sx={{ position: 'relative', isolation: 'isolate', width: { xs: '100%', md: 'auto' } }}>
                            <ToastCard item={item} isExiting={isExiting} onStartExit={onStartExit} />
                            {index === VISIBLE_TOASTS - 1 &&
                                overflow.map((waitingItem, layerIndex) => (
                                    <Box
                                        key={waitingItem.key}
                                        inert
                                        aria-hidden
                                        sx={{
                                            position: 'absolute',
                                            insetInline: 0,
                                            top: -(layerIndex + 1) * TOAST_LAYER_HEIGHT,
                                            bottom: (layerIndex + 1) * TOAST_LAYER_HEIGHT,
                                            transform: layerIndex % 2 === 0 ? 'rotate(-2deg)' : 'rotate(2deg)',
                                            transformOrigin: 'center top',
                                            zIndex: -(layerIndex + 1),
                                            pointerEvents: 'none',
                                        }}
                                    >
                                        <ToastCard item={waitingItem} />
                                    </Box>
                                ))}
                        </Box>
                    </Snackbar>
                );
            })}
        </>
    );
}
