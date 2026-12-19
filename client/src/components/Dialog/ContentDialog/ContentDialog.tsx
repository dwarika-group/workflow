import { useId } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Tab, Tabs } from '@mui/material';
import { hiddenDialogSx, dialogZIndexSx } from 'components/Dialog/stack';
import { ContentDialogContext, useContentDialogViewModel } from './ContentDialog.viewmodel';
import type { ContentDialogProps } from './ContentDialog.types';
import { useDialogItemOpen } from '../itemBinding';
import { useDialogInstanceId } from '../instances';
import { APP_SPACING } from 'config/theme';

const dialogHeight = { xs: 'min(75dvh, calc(100% - 24px))', sm: 'calc(100% - 64px)' };

export function ContentDialog<TabValue extends string>({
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
    tabs,
    sx,
}: ContentDialogProps<TabValue>) {
    const open = useDialogItemOpen(isOpen, onCancel);
    const instanceId = useDialogInstanceId();
    const tabGroupId = useId();
    const panelId = `${tabGroupId}-panel`;
    const { ctxValue, computedDisabled, resolvedCancelLabel, resolvedOnConfirm, suppressed } =
        useContentDialogViewModel({
            isOpen: open,
            onConfirm,
            cancelLabel,
            confirmDisabled,
            type,
            skipDirtyCheck,
        });

    return (
        <ContentDialogContext.Provider value={ctxValue}>
            <Dialog
                id={instanceId}
                open={open}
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
                                ...(fullHeight ? { height: dialogHeight } : { maxHeight: dialogHeight }),
                            },
                            suppressed ? hiddenDialogSx : {},
                        ],
                    },
                    backdrop: { sx: suppressed ? hiddenDialogSx : {} },
                }}
            >
                <DialogTitle sx={{ p: APP_SPACING }}>{title}</DialogTitle>
                {tabs && (
                    <Paper
                        elevation={24}
                        square
                        sx={{ flexShrink: 0, px: APP_SPACING, borderTop: 1, borderColor: 'divider', boxShadow: 'none' }}
                    >
                        <Tabs
                            aria-label={tabs.label ?? title}
                            value={tabs.value}
                            onChange={(_, value: TabValue) => tabs.onChange(value)}
                            variant="scrollable"
                            scrollButtons={tabs.showScrollButtons ? 'auto' : false}
                            allowScrollButtonsMobile={tabs.showScrollButtons}
                            sx={{
                                '& .MuiTabs-list': { width: 'max-content', minWidth: '100%', justifyContent: 'center' },
                            }}
                        >
                            {tabs.items.map(({ value, label }) => (
                                <Tab
                                    key={value}
                                    id={`${tabGroupId}-${value}`}
                                    aria-controls={panelId}
                                    value={value}
                                    label={label}
                                />
                            ))}
                        </Tabs>
                    </Paper>
                )}
                <DialogContent
                    ref={contentRef}
                    dividers
                    {...(tabs && { id: panelId, role: 'tabpanel', 'aria-labelledby': `${tabGroupId}-${tabs.value}` })}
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
                        <Button onClick={resolvedOnConfirm} color="primary" disabled={!open || computedDisabled}>
                            {confirmLabel}
                        </Button>
                    )}
                </DialogActions>
            </Dialog>
        </ContentDialogContext.Provider>
    );
}
