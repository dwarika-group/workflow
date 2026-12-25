import { useLayoutEffect, useRef } from 'react';
import { Box, CircularProgress, Typography } from '@mui/material';

interface DeviceDialogLogcatProps {
    lines: string[] | null;
    failed: boolean;
}

const STICK_DISTANCE = 24;

export function DeviceDialogLogcat({ lines, failed }: DeviceDialogLogcatProps) {
    const viewRef = useRef<HTMLDivElement>(null);
    const stickRef = useRef(true);

    useLayoutEffect(() => {
        const view = viewRef.current;
        if (view && stickRef.current) view.scrollTop = view.scrollHeight;
    }, [lines]);

    if (failed) {
        return (
            <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
                Logs could not be loaded
            </Typography>
        );
    }

    if (!lines) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress size={32} />
            </Box>
        );
    }

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: 280,
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
                overflow: 'hidden',
            }}
        >
            <Box
                ref={viewRef}
                onScroll={(e) => {
                    const view = e.currentTarget;
                    stickRef.current = view.scrollHeight - view.scrollTop - view.clientHeight < STICK_DISTANCE;
                }}
                sx={{
                    fontFamily: '"Courier New", Courier, monospace',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    lineHeight: 1.7,
                    flex: 1,
                    p: 2,
                    overflowY: 'auto',
                    overflowX: 'hidden',
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                }}
            >
                {lines.map((line, i) => (
                    <div key={i}>{line}</div>
                ))}
            </Box>
        </Box>
    );
}
