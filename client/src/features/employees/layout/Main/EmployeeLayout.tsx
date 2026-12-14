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
        canWrite,
        writeLocked,
        canReadPerformance,
        canWritePerformance,
        canReadAttendance,
        canWriteAttendance,
        userId,
        dialogTarget,
        setDialogTarget,
        employeeForceEnable,
        setEmployeeForceEnable,
        setCreateInitialData,
        restorePendingFiles,
        setRestorePendingFiles,
        dialogIsOwner,
        actingIsOwner,
        initialDialogData,
        pendingServerErrors,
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
                onClick: () => {
                    setCreateInitialData(null);
                    setDialogTarget({ mode: 'create' });
                    setEmployeeForceEnable(false);
                    setRestorePendingFiles(null);
                },
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            overlay={
                <DialogItemScope
                    present={
                        !dialogTarget ||
                        !('item' in dialogTarget) ||
                        displayItems.some(({ id }) => id === dialogTarget.item.id)
                    }
                >
                    <EmployeeDialog
                        isOpen={dialogTarget !== null}
                        mode={dialogTarget?.mode ?? 'create'}
                        employeeId={dialogTarget && 'item' in dialogTarget ? dialogTarget.item.id : undefined}
                        initialData={initialDialogData}
                        initialAvatarFile={restorePendingFiles?.avatarFile}
                        initialRecordFiles={restorePendingFiles?.recordFiles}
                        is_owner={dialogIsOwner}
                        actingIsOwner={actingIsOwner}
                        forceEnable={employeeForceEnable}
                        serverFieldErrors={pendingServerErrors}
                        onConfirm={handleConfirm}
                        onCancel={() => {
                            setCreateInitialData(null);
                            setDialogTarget(null);
                            setRestorePendingFiles(null);
                        }}
                    />
                </DialogItemScope>
            }
        >
            <EmployeeItemRecord
                items={displayItems}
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
