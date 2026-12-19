import { useId } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';
import { hiddenDialogSx, dialogZIndexSx } from 'components/Dialog/stack';
import { useConfirmDialogViewModel } from './ConfirmDialog.viewmodel';
import { useDialogItemOpen } from '../itemBinding';
import { useDialogInstanceId } from '../instances';
import type { ConfirmDialogProps } from './ConfirmDialog.types';

export default function ConfirmDialog({ isOpen, itemPresent, description, onConfirm, onCancel }: ConfirmDialogProps) {
    const open = useDialogItemOpen(isOpen, onCancel, itemPresent);
    const instanceId = useDialogInstanceId();
    const titleId = useId();
    const { frozenDescription, suppressed } = useConfirmDialogViewModel({ isOpen: open, description });

    return (
        <Dialog
            id={instanceId}
            open={open}
            onClose={onCancel}
            aria-labelledby={titleId}
            maxWidth="xs"
            fullWidth
            sx={dialogZIndexSx}
            slotProps={{
                paper: { sx: suppressed ? hiddenDialogSx : {} },
                backdrop: { sx: suppressed ? hiddenDialogSx : {} },
            }}
        >
            <DialogTitle id={titleId}>Confirm action</DialogTitle>
            <DialogContent>
                <DialogContentText>{frozenDescription}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button autoFocus onClick={onCancel} color="inherit">
                    No
                </Button>
                <Button autoFocus disabled={!open} onClick={onConfirm} color="primary">
                    Yes
                </Button>
            </DialogActions>
        </Dialog>
    );
}
