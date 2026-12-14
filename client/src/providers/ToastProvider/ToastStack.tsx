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
import type { ToastStackProps } from './ToastStack.types';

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
                            {index === VISIBLE_TOASTS - 1 &&
                                overflow.map(({ key }, layerIndex) => (
                                    <Paper
                                        key={key}
                                        aria-hidden
                                        elevation={4}
                                        sx={{
                                            position: 'absolute',
                                            top: -(layerIndex + 1) * TOAST_LAYER_HEIGHT,
                                            left: layerIndex % 2 === 0 ? 5 : 13,
                                            right: layerIndex % 2 === 0 ? 13 : 5,
                                            height: (layerIndex + 1) * TOAST_LAYER_HEIGHT + 8,
                                            zIndex: -layerIndex,
                                            bgcolor: 'background.paper',
                                            border: 1,
                                            borderColor: 'divider',
                                            pointerEvents: 'none',
                                        }}
                                    />
                                ))}
                            <Paper
                                data-ignore-device-activity={item.ignoreDeviceActivity || undefined}
                                elevation={4}
                                sx={{
                                    animation: isExiting
                                        ? `${fadeDown} ${TOAST_EXIT_MS}ms ease forwards`
                                        : `${fadeUp} ${TOAST_EXIT_MS}ms ease`,
                                    position: 'relative',
                                    overflow: 'hidden',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 1,
                                    px: 2,
                                    py: 1.25,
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
                                    <Button
                                        size="small"
                                        color="secondary"
                                        onClick={() => onStartExit(item.key, 'undo')}
                                    >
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
                        </Box>
                    </Snackbar>
                );
            })}
        </>
    );
}
