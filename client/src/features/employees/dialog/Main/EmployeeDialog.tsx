import { Box } from '@mui/material';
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
                tabs={
                    visibleTabs.length > 1
                        ? {
                              items: visibleTabs.map(({ id, label }) => ({ value: id, label })),
                              value: activeTab,
                              onChange: handleTabChange,
                          }
                        : undefined
                }
                type={frozenMode === 'edit' ? 'modify' : 'create'}
                skipDirtyCheck={forceEnable}
                onCancel={onCancel}
                onExited={clearIdCard}
                onConfirm={isView ? undefined : handleConfirm}
                confirmDisabled={checking}
                sx={showIdCard ? { '& .MuiDialogContent-root': { py: 0 } } : undefined}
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
