import { Box, Paper, Tab, Tabs } from '@mui/material';
import { useDialogItemOpen } from 'components/Dialog/itemBinding';
import { ContentDialog, ContentDialogState, ConfirmDialog } from 'components';
import type { EmployeeDialogProps } from './EmployeeDialog.types';
import { useEmployeeDialogViewModel } from './EmployeeDialog.viewmodel';
import { toDirtyView } from './EmployeeDialog.model';
import { AvatarCropDialog } from './AvatarCropDialog';
import { EmployeeDialogIdCardTab } from './EmployeeDialogIdCardTab';
import { EmployeeDialogGeneralTab } from './EmployeeDialogGeneralTab';
import { EmployeeDialogRecordsTab } from './EmployeeDialogRecordsTab';
import { EmployeeDialogAccountTab } from './EmployeeDialogAccountTab';
import { EmployeeDialogMembersTab } from './EmployeeDialogMembersTab';
import { EmployeeDialogAddressTab } from './EmployeeDialogAddressTab';
import { APP_SPACING } from 'config/theme';

export default function EmployeeDialog(props: EmployeeDialogProps) {
    const { forceEnable, onCancel } = props;
    const isOpen = useDialogItemOpen(props.isOpen, onCancel);
    const vm = useEmployeeDialogViewModel({ ...props, isOpen });
    const {
        frozenMode,
        isNestedDialogOpen,
        avatarCropFile,
        cancelAvatarCrop,
        confirmAvatarCrop,
        form,
        idCard,
        clearIdCard,
        recordsRowsApi,
        accountsRowsApi,
        membersRowsApi,
        addressesRowsApi,
        activeTab,
        handleTabChange,
        visibleTabs,
        showTabStrip,
        tabsRef,
        tabsScrollable,
        initialFormRef,
        contentRef,
        avatarRemoveTarget,
        cancelRemoveAvatar,
        confirmRemoveAvatar,
        handleConfirm,
        dialogTitle,
        isFormValid,
        isView,
        checking,
    } = vm;

    const showIdCard = activeTab === 'id-card';

    return (
        <>
            <ContentDialog
                isOpen={isOpen && !isNestedDialogOpen}
                contentRef={contentRef}
                title={dialogTitle}
                type={frozenMode === 'edit' && !forceEnable ? 'modify' : 'create'}
                onCancel={onCancel}
                onExited={clearIdCard}
                onConfirm={isView ? undefined : handleConfirm}
                confirmDisabled={checking}
                sx={showIdCard ? { '& .MuiDialogContent-root': { pb: 0 } } : undefined}
            >
                <ContentDialogState
                    valid={isFormValid}
                    current={{
                        ...form,
                        records: recordsRowsApi.rows,
                        accounts: accountsRowsApi.rows,
                        members: membersRowsApi.rows,
                        addresses: addressesRowsApi.rows,
                    }}
                    initialRef={initialFormRef}
                    select={toDirtyView}
                />
                {showTabStrip && (
                    <Paper
                        elevation={24}
                        square
                        sx={{
                            flexShrink: 0,
                            position: 'sticky',
                            top: '-12px',
                            zIndex: (theme) => theme.zIndex.modal + 1,
                            mx: -1.5,
                            px: 1.5,
                            mb: showIdCard ? 0 : APP_SPACING,
                            borderBottom: 1,
                            borderColor: 'divider',
                            boxShadow: 'none',
                        }}
                    >
                        <Tabs
                            ref={tabsRef}
                            value={false}
                            variant="scrollable"
                            scrollButtons={false}
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                right: 0,
                                visibility: 'hidden',
                                pointerEvents: 'none',
                            }}
                        >
                            {visibleTabs.map((tab) => (
                                <Tab key={tab.id} value={tab.id} label={tab.label} />
                            ))}
                        </Tabs>
                        <Tabs
                            value={activeTab}
                            onChange={(_, v) => handleTabChange(v)}
                            centered={!tabsScrollable}
                            variant={tabsScrollable ? 'scrollable' : 'standard'}
                            scrollButtons={false}
                        >
                            {visibleTabs.map((tab) => (
                                <Tab key={tab.id} value={tab.id} label={tab.label} />
                            ))}
                        </Tabs>
                    </Paper>
                )}

                <Box sx={{ width: '100%' }}>
                    {activeTab === 'general' && <EmployeeDialogGeneralTab vm={vm} />}
                    {showIdCard && <EmployeeDialogIdCardTab card={idCard} />}
                    {activeTab === 'records' && <EmployeeDialogRecordsTab vm={vm} />}
                    {activeTab === 'account' && <EmployeeDialogAccountTab vm={vm} />}
                    {activeTab === 'members' && <EmployeeDialogMembersTab vm={vm} />}
                    {activeTab === 'address' && <EmployeeDialogAddressTab vm={vm} />}
                </Box>
            </ContentDialog>
            {isOpen && avatarCropFile && (
                <AvatarCropDialog file={avatarCropFile} onCancel={cancelAvatarCrop} onConfirm={confirmAvatarCrop} />
            )}
            <ConfirmDialog
                isOpen={isOpen && avatarRemoveTarget}
                description="Do you really want to remove this photo?"
                onCancel={cancelRemoveAvatar}
                onConfirm={confirmRemoveAvatar}
            />
        </>
    );
}
