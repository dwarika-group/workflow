import Box from '@mui/material/Box';

export function StatusBarBackdrop() {
    return (
        <Box
            aria-hidden
            sx={{
                display: { xs: 'block', md: 'none' },
                position: 'fixed',
                inset: '0 0 auto',
                // WebKit can retain the previous tint behind a full-screen backdrop.
                // A solid strip taller than 10px supplies the current backdrop color.
                height: 12,
                bgcolor: 'background.default',
                pointerEvents: 'none',
            }}
        />
    );
}
