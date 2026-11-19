import { lazy, memo, Suspense, useState } from 'react';
import { Box, Divider, Drawer, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useIsDesktop } from 'hooks/useResponsive';
import { DRAWER_WIDTH, paperSx } from './NoteDrawerLayout.model';
import { useNoteDrawerViewModel } from './NoteDrawerLayout.viewmodel';
import { useNoteContext } from 'providers/NoteProvider';

const RichNoteContent = lazy(() => import('components/NoteEditor/RichNoteContent'));

export default memo(function NoteDrawerLayout() {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { isOpen: open, close: onClose } = useNoteContext();
    const note = useNoteDrawerViewModel();
    const [hasOpened, setHasOpened] = useState(open);
    if (open && !hasOpened) setHasOpened(true);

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
                {hasOpened && (
                    <Suspense fallback={null}>
                        <RichNoteContent {...note} />
                    </Suspense>
                )}
            </Box>
        </Box>
    );

    if (isDesktop) {
        return (
            <Box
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
