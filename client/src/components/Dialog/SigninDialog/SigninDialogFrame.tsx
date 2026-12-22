import type { ReactNode } from 'react';
import { Avatar, Box, Dialog, DialogContent, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { hiddenDialogSx } from 'components/Dialog/stack';
import { DIALOG_WIDTH, BACKDROP_PHOTOS, backdropAnimation } from './SigninDialog.model';
import { PROTECTED_IMAGE_PROPS, PROTECTED_IMAGE_STYLE } from 'utils/protectedImage';
import { ORG_NAME, ORG_TYPE } from 'config/env';

export function SigninDialogFrame({
    isOpen,
    suppressed,
    children,
    showBranding = true,
    solidBackdrop = true,
    onBack,
}: {
    isOpen: boolean;
    suppressed: boolean;
    children: ReactNode;
    showBranding?: boolean;
    solidBackdrop?: boolean;
    onBack?: () => void;
}) {
    const theme = useTheme();
    return (
        <Dialog
            open={isOpen}
            onClose={(_event, reason) => {
                if (reason === 'escapeKeyDown') onBack?.();
            }}
            maxWidth={false}
            sx={{ zIndex: theme.zIndex.tooltip + 1 }}
            slotProps={{
                backdrop: {
                    sx: [solidBackdrop && { bgcolor: 'background.default' }, suppressed && hiddenDialogSx],
                },
                paper: {
                    sx: [
                        {
                            width: DIALOG_WIDTH,
                            maxWidth: 'calc(100vw - 32px)',
                            m: 2,
                            maxHeight: 'calc(100% - 32px)',
                            overflow: 'hidden',
                        },
                        suppressed ? hiddenDialogSx : {},
                    ],
                },
            }}
        >
            {showBranding && (
                <Box
                    sx={{
                        bgcolor: 'common.black',
                        px: 4,
                        pt: 3,
                        pb: 3,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 1.5,
                        position: 'relative',
                        overflow: 'hidden',
                        '&::after': {
                            content: '""',
                            position: 'absolute',
                            inset: 0,
                            background: 'rgba(0,0,0,0.65)',
                            pointerEvents: 'none',
                        },
                    }}
                >
                    {BACKDROP_PHOTOS.map((url, index) => (
                        <Box
                            key={url}
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                ...PROTECTED_IMAGE_STYLE,
                                backgroundImage: `url(${url})`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                                opacity: index === 0 ? 1 : 0,
                                animation: backdropAnimation(index),
                                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                            }}
                        />
                    ))}
                    <Avatar
                        src="/favicon.svg"
                        {...PROTECTED_IMAGE_PROPS}
                        slotProps={{ img: { ...PROTECTED_IMAGE_PROPS, style: PROTECTED_IMAGE_STYLE } }}
                        sx={{
                            width: 56,
                            height: 56,
                            bgcolor: 'rgba(255,255,255,0.15)',
                            border: '2px solid rgba(255,255,255,0.25)',
                            zIndex: 1,
                        }}
                    />
                    <Box sx={{ textAlign: 'center', color: 'white', zIndex: 1 }}>
                        <Typography variant="h6" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                            {ORG_NAME}
                        </Typography>
                        <Typography
                            sx={{
                                opacity: 0.7,
                                letterSpacing: 2.5,
                                textTransform: 'uppercase',
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                mt: 0.5,
                            }}
                        >
                            {ORG_TYPE}
                        </Typography>
                    </Box>
                </Box>
            )}

            <DialogContent sx={{ px: { xs: 1.5, sm: 4 }, pt: 4, pb: 5 }}>{children}</DialogContent>
        </Dialog>
    );
}
