import { lazy, memo, Suspense } from 'react';
import { Box, CircularProgress, Divider, Drawer, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useIsDesktop } from 'hooks/useResponsive';
import { DRAWER_WIDTH, paperSx } from './NoteDrawerLayout.model';
import { useNoteDrawerViewModel } from './NoteDrawerLayout.viewmodel';
import type { createNoteDraft } from './noteDraft';
import { useNoteContext } from 'providers/NoteProvider';

const RichNoteContent = lazy(() => import('components/NoteEditor/RichNoteContent'));

function NoteLoading() {
    return (
        <Box sx={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center', p: 1.5 }}>
            <CircularProgress size={22} aria-label="Opening note" />
        </Box>
    );
}

export default memo(function NoteDrawerLayout({ draft }: { draft: ReturnType<typeof createNoteDraft> }) {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { isOpen: open, close: onClose } = useNoteContext();
    const note = useNoteDrawerViewModel(draft, open);

    const noteContent = (
        <Box
            sx={{
                width: DRAWER_WIDTH,
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
            }}
        >
            <Box
                sx={{
                    px: 2,
                    py: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                }}
            >
                <Typography
                    variant="overline"
                    sx={{
                        fontWeight: 700,
                        letterSpacing: 2,
                        color: 'text.secondary',
                        fontSize: '0.7rem',
                    }}
                >
                    Note
                </Typography>
            </Box>
            <Divider />
            <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
                <Suspense fallback={<NoteLoading />}>
                    <RichNoteContent {...note} isOpen={open} />
                </Suspense>
            </Box>
        </Box>
    );

    if (isDesktop) {
        return (
            <Box
                inert={!open || undefined}
                sx={{
                    flexShrink: 0,
                    overflow: 'hidden',
                    width: open ? DRAWER_WIDTH : 0,
                    transition: theme.transitions.create('width', {
                        easing: open ? theme.transitions.easing.easeOut : theme.transitions.easing.sharp,
                        duration: open
                            ? theme.transitions.duration.enteringScreen
                            : theme.transitions.duration.leavingScreen,
                    }),
                }}
            >
                <Box
                    sx={{
                        width: DRAWER_WIDTH,
                        height: '100%',
                        bgcolor: 'background.paper',
                        borderLeft: `1px solid ${theme.palette.divider}`,
                        overflow: 'hidden',
                    }}
                >
                    {noteContent}
                </Box>
            </Box>
        );
    }

    return (
        <Drawer
            variant="temporary"
            anchor="right"
            open={open}
            onClose={onClose}
            ModalProps={{ keepMounted: true }}
            sx={{
                zIndex: (t) => t.zIndex.snackbar + 2,
                '& .MuiDrawer-paper': {
                    ...paperSx,
                    borderLeft: `1px solid ${theme.palette.divider}`,
                },
            }}
        >
            {noteContent}
        </Drawer>
    );
});
