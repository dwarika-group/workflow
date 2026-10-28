import { useCallback, useEffect, useState } from 'react';
import { Button, LinearProgress, Paper, Snackbar, Typography } from '@mui/material';
import CloseIcon from '@mui/icons-material/CloseTwoTone';
import { TooltipButton } from 'components';
import { fadeUp, fadeDown } from 'config/theme';
import {
    BOTTOM_NAV_HEIGHT,
    BOTTOM_NAV_PADDING_MOBILE,
    DESKTOP_TOAST_HEIGHT,
    FAB_GAP,
    FAB_GAP_MOBILE,
    MOBILE_TOAST_HEIGHT,
} from 'providers/LayoutProvider/LayoutProvider.model';
import { TOAST_DELAY_MS } from './ToastStack.model';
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

export function ToastStack({ queue, exitingKeys, onStartExit, onUndo, onDismiss }: ToastStackProps) {
    const handleAnimationEnd = useCallback(
        (key: string) => {
            const action = exitingKeys.get(key);
            if (!action) return;
            if (action === 'undo') onUndo(key);
            else onDismiss(key);
        },
        [exitingKeys, onUndo, onDismiss],
    );

    return (
        <>
            {queue.map((item, index) => {
                const isExiting = exitingKeys.has(item.key);
                return (
                    <Snackbar
                        key={item.key}
                        open
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                        sx={{
                            zIndex: (theme) => theme.zIndex.snackbar + 2,
                            left: { xs: FAB_GAP_MOBILE, md: FAB_GAP },
                            right: { xs: FAB_GAP_MOBILE, md: 'auto' },
                            bottom: {
                                xs: `${BOTTOM_NAV_HEIGHT + BOTTOM_NAV_PADDING_MOBILE + FAB_GAP_MOBILE + index * MOBILE_TOAST_HEIGHT}px !important`,
                                md: `${FAB_GAP + index * DESKTOP_TOAST_HEIGHT}px !important`,
                            },
                        }}
                    >
                        <Paper
                            elevation={6}
                            onAnimationEnd={(e) => {
                                if (e.target === e.currentTarget) handleAnimationEnd(item.key);
                            }}
                            sx={{
                                animation: isExiting ? `${fadeDown} 0.22s ease forwards` : `${fadeUp} 0.22s ease`,
                                position: 'relative',
                                overflow: 'hidden',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                px: 2,
                                py: 1.25,
                                width: { xs: '100%', md: 'auto' },
                                minWidth: { xs: 'auto', md: 288 },
                                bgcolor: 'grey.900',
                                color: 'common.white',
                                borderRadius: 1,
                            }}
                        >
                            <Typography variant="body2" sx={{ flex: 1 }}>
                                {item.message}
                            </Typography>
                            {item.undo && (
                                <Button size="small" color="secondary" onClick={() => onStartExit(item.key, 'undo')}>
                                    Undo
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
                            {item.showProgress !== false && <CountdownBar enqueuedAt={item.enqueuedAt} />}
                        </Paper>
                    </Snackbar>
                );
            })}
        </>
    );
}
