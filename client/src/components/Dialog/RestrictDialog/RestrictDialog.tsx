import { StatusBarBackdrop } from '../StatusBarBackdrop';
import { Dialog, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { formatCountdown } from 'utils/dayjs';
import { useRestrictDialogViewModel } from './RestrictDialog.viewmodel';
import type { RestrictDialogProps } from './RestrictDialog.types';

export function RestrictDialog({ isOpen, message, releasedAt, onExhaust }: RestrictDialogProps) {
    const { remaining } = useRestrictDialogViewModel({ isOpen, releasedAt, onExhaust });
    const theme = useTheme();

    return (
        <Dialog
            open={isOpen}
            maxWidth="xs"
            fullWidth
            sx={{ zIndex: theme.zIndex.tooltip + 1 }}
            slotProps={{ backdrop: { children: <StatusBarBackdrop />, sx: { bgcolor: 'background.default' } } }}
        >
            <DialogTitle>Just a moment</DialogTitle>
            <DialogContent>
                <DialogContentText sx={{ whiteSpace: 'pre-line' }}>
                    {`${message}\n\nTrying again in ${formatCountdown(remaining)}.`}
                </DialogContentText>
            </DialogContent>
        </Dialog>
    );
}
