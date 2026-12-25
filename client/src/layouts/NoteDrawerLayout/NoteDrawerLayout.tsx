import { memo } from 'react';
import { refuseFileDrop } from 'components/NoteEditor/NoteEditor.model';
import RichNoteContent from 'components/NoteEditor/RichNoteContent';
import { Box, Divider, Drawer, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useIsDesktop } from 'hooks/useResponsive';
import { DESKTOP_DRAWER_WIDTH, DRAWER_WIDTH, drawerPaperSx } from 'providers/LayoutProvider/LayoutProvider.model';
import { useNoteDrawerViewModel } from './NoteDrawerLayout.viewmodel';
import type { createNoteDraft } from './noteDraft';
import { useNoteContext } from 'providers/NoteProvider';

export default memo(function NoteDrawerLayout({ draft }: { draft: ReturnType<typeof createNoteDraft> }) {
    const theme = useTheme();
    const isDesktop = useIsDesktop();
    const { isOpen: open, close: onClose } = useNoteContext();
    const note = useNoteDrawerViewModel(draft, open);

    const noteContent = (
        <Box
            sx={{
                width: isDesktop ? DESKTOP_DRAWER_WIDTH : DRAWER_WIDTH,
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
                <RichNoteContent {...note} isOpen={open} />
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
                    width: open ? DESKTOP_DRAWER_WIDTH : 0,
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
                        width: DESKTOP_DRAWER_WIDTH,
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
            onDragOver={refuseFileDrop}
            onDrop={refuseFileDrop}
            sx={{
                zIndex: (t) => t.zIndex.snackbar + 2,
                '& .MuiDrawer-paper': {
                    ...drawerPaperSx,
                    borderLeft: `1px solid ${theme.palette.divider}`,
                },
            }}
        >
            {noteContent}
        </Drawer>
    );
});
