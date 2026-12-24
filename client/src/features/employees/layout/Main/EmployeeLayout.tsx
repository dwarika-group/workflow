import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/employees/vector/EmptyVector';
import { EmployeeItemRecord } from 'features/employees/record/Main';
import { EmployeeDialog } from 'features/employees/dialog/Main';
import { TABS } from './EmployeeLayout.model';
import { useEmployeeLayoutViewModel } from './EmployeeLayout.viewmodel';

export default function EmployeeLayout() {
    const {
        tab,
        setTab,
        displayItems,
        paginationResetKey,
        canWrite,
        writeLocked,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        userId,
        employeeDialog,
        actingIsOwner,
        employeeDialogPropsOf,
        pendingAddIds,
        pendingUpdateIds,
        pendingDeactivateIds,
        pendingReactivateIds,
        handleConfirm,
        handleView,
        handleEdit,
        handlePerformance,
        handleAttendance,
        handleDelete,
        handleRestore,
    } = useEmployeeLayoutViewModel();

    return (
        <PageLayout
            disableScroll
            placeholder={{
                show: displayItems.length === 0,
                vector: <EmptyVector />,
                title: 'Nothing here yet',
                readModeDescription: 'Employees will appear here',
                writeModeDescription: 'Tap + to create an employee',
                canWrite: tab === 'ACTIVE' && canWrite,
            }}
            fab={{
                show: tab === 'ACTIVE' && canWrite,
                disabled: writeLocked,
                tooltip: 'Create employee',
                onClick: () => employeeDialog.open({ mode: 'create', forceEnable: false }),
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            overlay={
                <DialogInstances of={employeeDialog} live={employeeDialogPropsOf}>
                    {(instance, { isOpen, close, live }) => (
                        <DialogItemScope
                            present={!instance.item || displayItems.some(({ id }) => id === instance.item?.id)}
                        >
                            <EmployeeDialog
                                isOpen={isOpen}
                                mode={instance.mode}
                                employeeId={instance.item?.id}
                                initialData={live.initialData}
                                storage={live.storage}
                                initialAvatarFile={instance.pendingFiles?.avatarFile}
                                initialRecordFiles={instance.pendingFiles?.recordFiles}
                                is_owner={live.isOwner}
                                actingIsOwner={actingIsOwner}
                                forceEnable={instance.forceEnable}
                                serverFieldErrors={instance.serverErrors}
                                onConfirm={(data, avatarFile, recordFiles) =>
                                    handleConfirm(instance, close, data, avatarFile, recordFiles)
                                }
                                onCancel={close}
                            />
                        </DialogItemScope>
                    )}
                </DialogInstances>
            }
        >
            <EmployeeItemRecord
                items={displayItems}
                paginationResetKey={paginationResetKey}
                is_deleted={tab === 'INACTIVE'}
                canWrite={canWrite}
                canReadPerformance={canReadPerformance}
                canWritePerformance={canWritePerformance}
                canReadAttendance={canReadAttendance}
                canWriteAttendance={canWriteAttendance}
                authEmployeeId={userId}
                onView={handleView}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onRestore={handleRestore}
                onPerformance={handlePerformance}
                onAttendance={handleAttendance}
                pendingAddIds={pendingAddIds}
                pendingUpdateIds={pendingUpdateIds}
                pendingDeactivateIds={pendingDeactivateIds}
                pendingReactivateIds={pendingReactivateIds}
            />
        </PageLayout>
    );
}
