import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { hiddenDialogSx, dialogZIndexSx } from 'components/Dialog/stack';
import { ContentDialogContext, useContentDialogViewModel } from './ContentDialog.viewmodel';
import type { ContentDialogProps } from './ContentDialog.types';
import { APP_SPACING } from 'config/theme';

export function ContentDialog({
    isOpen,
    title,
    children,
    onCancel,
    onExited,
    onConfirm,
    type = 'create',
    confirmLabel = 'Save',
    cancelLabel,
    confirmDisabled,
    skipDirtyCheck,
    cancelDisabled,
    fullHeight,
    maxWidth,
    contentRef,
    sx,
}: ContentDialogProps) {
    const { ctxValue, computedDisabled, resolvedCancelLabel, resolvedOnConfirm, suppressed } =
        useContentDialogViewModel({
            isOpen,
            onConfirm,
            cancelLabel,
            confirmDisabled,
            type,
            skipDirtyCheck,
        });

    return (
        <ContentDialogContext.Provider value={ctxValue}>
            <Dialog
                open={isOpen}
                onClose={cancelDisabled ? undefined : onCancel}
                fullWidth
                maxWidth={maxWidth}
                sx={[dialogZIndexSx, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}
                slotProps={{
                    transition: { onExited },
                    paper: {
                        sx: [
                            {
                                m: { xs: 1.5 },
                                width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
                                ...(fullHeight
                                    ? { height: { xs: '75vh', sm: 'calc(100% - 64px)' } }
                                    : { maxHeight: { xs: '75vh', sm: 'calc(100% - 64px)' } }),
                            },
                            suppressed ? hiddenDialogSx : {},
                        ],
                    },
                    backdrop: { sx: suppressed ? hiddenDialogSx : {} },
                }}
            >
                <DialogTitle sx={{ p: APP_SPACING }}>{title}</DialogTitle>
                <DialogContent
                    ref={contentRef}
                    dividers
                    sx={[
                        { p: APP_SPACING, overflowX: 'hidden' },
                        fullHeight
                            ? { display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden' }
                            : {},
                    ]}
                >
                    {children}
                </DialogContent>
                <DialogActions sx={{ p: { xs: 1.5, sm: 1 } }}>
                    <Button onClick={onCancel} color="inherit" disabled={cancelDisabled}>
                        {resolvedCancelLabel}
                    </Button>
                    {resolvedOnConfirm && (
                        <Button onClick={resolvedOnConfirm} color="primary" disabled={computedDisabled}>
                            {confirmLabel}
                        </Button>
                    )}
                </DialogActions>
            </Dialog>
        </ContentDialogContext.Provider>
    );
}
