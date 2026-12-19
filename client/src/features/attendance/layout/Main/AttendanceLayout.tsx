import { hasDialogItem } from 'components/Dialog/itemBinding';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { Box } from '@mui/material';
import EmptyVector from 'features/attendance/shared/vector/EmptyVector';
import { NO_AVERAGES } from 'features/attendance/shared/service/AttendanceService';
import { EmployeeCard } from 'features/attendance/records/widget/EmployeeCard';
import { AttendanceSummaryCard } from 'features/attendance/records/widget/AttendanceSummaryCard';
import { AttendanceItemRecord } from 'features/attendance/records/record';
import { DeviceItemRecord } from 'features/attendance/devices/record/Device';
import { getResponsiveGridColumns } from 'layouts/grid.model';
import { PageLayout } from 'layouts/PageLayout';
import { AttendanceAveragesCard, ConfirmDialog, ContentDialog, DialogInstances } from 'components';
import { FilterDialog } from 'features/attendance/records/dialog/Filter';
import { DeviceDialog } from 'features/attendance/devices/dialog/Device';
import { DeviceEmployeesDialog } from 'features/attendance/devices/dialog/DeviceEmployees';
import { LeaveItemRecord } from 'features/timetables/leave/record';
import { LeaveDialog } from 'features/timetables/leave/dialog';
import { useAttendanceLayoutViewModel } from './AttendanceLayout.viewmodel';
import { APP_SPACING } from 'config/theme';

export default function AttendanceLayout() {
    const {
        tabs,
        tab,
        setTab,
        hasAttendance,
        canWrite,
        writeLocked,
        hasWriteAccess,
        placeholder,
        reportDeviceOptions,
        filterDialog,
        handleApply,
        filterEmployee,
        filterDevice,
        month,
        year,
        activeEmployees,
        selfEmployee,
        handleCreateDevice,
        handleEditDevice,
        handleDeviceSave,
        handleDevicePending,
        pendingDeviceIds,
        handleRemoveDevice,
        handleRepairDevice,
        handleDebugDevice,
        handleCloseLogDialog,
        handleDeviceEmployees,
        handleRestoreDevice,
        dialogDeviceIds,
        removeConfirmOpen,
        handleCancelRemove,
        handleConfirmRemove,
        repairConfirmOpen,
        handleCancelRepair,
        handleConfirmRepair,
        restoreConfirmOpen,
        handleCancelRestore,
        handleConfirmRestore,
        logDialogOpen,
        logDialogTitle,
        logContent,
        logDone,
        logEndRef,
        leaveDialog,
        leaveDialogDataOf,
        openCreateLeave,
        handleSaveLeave,
        leaveDialogEmployees,
        leaves,
        closedWeekdays,
        closedDates,
        handleModifyLeave,
        handleRemoveLeave,
        pendingLeaveAddIds,
        filteredLeaves,
        employeesDialogOpen,
        setEmployeesDialogOpen,
        cachedBleDevice,
        preloadedEmployeeIds,
        setPreloadedEmployeeIds,
        deviceDialogOpen,
        setDeviceDialogOpen,
        deviceDialogMode,
        deviceDialogTarget,
        pendingBleDevice,
        deviceDialogCreateData,
        deviceServerErrors,
        onDeviceSaveFailure,
        handleDeviceRestore,
        handleDeviceEditRestore,
        employee,
        animKey,
        monthLabel,
        handleDownload,
        rows,
        displayRows,
        attendanceSummary,
        averages,
        displayDevices,
        managedDevices,
    } = useAttendanceLayoutViewModel();

    return (
        <PageLayout
            placeholder={{ ...placeholder, vector: <EmptyVector /> }}
            disableScroll
            fab={{
                show: hasAttendance && (tab !== 'DEVICES' || managedDevices.length < 100),
                tooltip: `Create ${tab === 'RECORDS' ? 'report' : tab === 'LEAVES' ? 'leave' : 'device'}`,
                onClick:
                    tab === 'RECORDS'
                        ? () => filterDialog.open(null)
                        : tab === 'LEAVES'
                          ? openCreateLeave
                          : handleCreateDevice,
            }}
            nav={{ tabs, value: tab, onChange: setTab }}
            overlay={
                <>
                    <ConfirmDialog
                        isOpen={removeConfirmOpen}
                        itemPresent={hasDialogItem(displayDevices, dialogDeviceIds.remove)}
                        description="Do you really want to remove this device?"
                        onCancel={handleCancelRemove}
                        onConfirm={handleConfirmRemove}
                    />
                    <ConfirmDialog
                        isOpen={repairConfirmOpen}
                        itemPresent={hasDialogItem(displayDevices, dialogDeviceIds.repair)}
                        description="Do you really want to repair this device?"
                        onCancel={handleCancelRepair}
                        onConfirm={handleConfirmRepair}
                    />
                    <ConfirmDialog
                        isOpen={restoreConfirmOpen}
                        itemPresent={hasDialogItem(displayDevices, dialogDeviceIds.restore)}
                        description="Do you really want to restore this device?"
                        onCancel={handleCancelRestore}
                        onConfirm={handleConfirmRestore}
                    />
                    <DialogItemScope present={hasDialogItem(displayDevices, dialogDeviceIds.log)}>
                        <ContentDialog
                            isOpen={logDialogOpen}
                            title={logDialogTitle}
                            onCancel={handleCloseLogDialog}
                            cancelDisabled={!logDone}
                        >
                            <Box
                                sx={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    height: 280,
                                    border: 1,
                                    borderColor: 'divider',
                                    borderRadius: 1,
                                    overflow: 'hidden',
                                }}
                            >
                                <Box
                                    sx={{
                                        fontFamily: '"Courier New", Courier, monospace',
                                        fontSize: '0.7rem',
                                        fontWeight: 600,
                                        lineHeight: 1.7,
                                        flex: 1,
                                        p: 2,
                                        overflowY: 'auto',
                                        overflowX: 'hidden',
                                        whiteSpace: 'pre-wrap',
                                        overflowWrap: 'anywhere',
                                    }}
                                >
                                    {logContent.map((line, i) => (
                                        <div key={i}>{line}</div>
                                    ))}
                                    <div ref={logEndRef} />
                                </Box>
                            </Box>
                        </ContentDialog>
                    </DialogItemScope>
                    <DialogInstances of={filterDialog}>
                        {(_, { isOpen, close }) => (
                            <FilterDialog
                                isOpen={isOpen}
                                initial={{ employee: filterEmployee, device: filterDevice, month, year }}
                                canChangeEmployee={canWrite && !writeLocked}
                                employeeOptions={hasWriteAccess ? activeEmployees : selfEmployee ? [selfEmployee] : []}
                                deviceOptions={reportDeviceOptions}
                                onApply={(values) => handleApply(values, close)}
                                onCancel={close}
                            />
                        )}
                    </DialogInstances>
                    <DialogInstances of={leaveDialog} live={leaveDialogDataOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={
                                    !instance.modifyId || filteredLeaves.some(({ id }) => id === instance.modifyId)
                                }
                            >
                                <LeaveDialog
                                    isOpen={isOpen}
                                    title={instance.modifyId ? 'Modify leave' : undefined}
                                    employees={leaveDialogEmployees}
                                    existingLeaves={leaves}
                                    initialData={live}
                                    singleRow={instance.modifyId !== null}
                                    forceEnable={instance.forceEnable}
                                    lockEmployee
                                    defaultEmployeeId={selfEmployee?.id}
                                    closedWeekdays={closedWeekdays}
                                    closedDates={closedDates}
                                    serverFieldErrors={instance.serverErrors}
                                    onAdd={(entries) => handleSaveLeave(entries, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogItemScope present={hasDialogItem(displayDevices, dialogDeviceIds.employees)}>
                        <DeviceEmployeesDialog
                            isOpen={hasWriteAccess && employeesDialogOpen}
                            bleDevice={cachedBleDevice}
                            initialEmployeeIds={preloadedEmployeeIds ?? undefined}
                            onClose={() => {
                                setEmployeesDialogOpen(false);
                                setPreloadedEmployeeIds(null);
                            }}
                        />
                    </DialogItemScope>
                    <DialogItemScope
                        present={
                            deviceDialogMode !== 'edit' ||
                            displayDevices.some(({ id }) => id === deviceDialogTarget?.id)
                        }
                    >
                        <DeviceDialog
                            isOpen={hasWriteAccess && deviceDialogOpen}
                            mode={deviceDialogMode}
                            initialData={deviceDialogTarget}
                            initialDevice={pendingBleDevice}
                            initialCreateData={deviceDialogCreateData}
                            serverFieldErrors={deviceServerErrors}
                            onSave={handleDeviceSave}
                            onCancel={() => setDeviceDialogOpen(false)}
                            onRestore={handleDeviceRestore}
                            onRestoreEdit={handleDeviceEditRestore}
                            onSaveFailure={onDeviceSaveFailure}
                            onPending={handleDevicePending}
                        />
                    </DialogItemScope>
                </>
            }
        >
            {tab === 'RECORDS' && employee && (
                <AttendanceItemRecord
                    key={animKey}
                    rows={displayRows}
                    hasFab={hasAttendance}
                    header={
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                gap: APP_SPACING,
                                px: APP_SPACING,
                                pt: APP_SPACING,
                            }}
                        >
                            <EmployeeCard
                                employee={employee}
                                monthLabel={monthLabel}
                                onDownload={handleDownload}
                                disabled={rows.length === 0}
                                index={0}
                            />
                            <Box
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: getResponsiveGridColumns(385, 'auto-fit'),
                                    gap: APP_SPACING,
                                }}
                            >
                                <AttendanceSummaryCard summary={attendanceSummary} index={1} />
                                <AttendanceAveragesCard
                                    title="Activity"
                                    summary={averages ?? NO_AVERAGES}
                                    index={2}
                                    fill
                                />
                            </Box>
                        </Box>
                    }
                />
            )}
            {tab === 'LEAVES' && (
                <LeaveItemRecord
                    items={filteredLeaves}
                    canWrite={canWrite}
                    ownEmployeeId={hasAttendance ? selfEmployee?.id : undefined}
                    writeLocked={writeLocked}
                    onModify={handleModifyLeave}
                    onRemove={handleRemoveLeave}
                    pendingAddIds={pendingLeaveAddIds}
                />
            )}
            {tab === 'DEVICES' && (
                <DeviceItemRecord
                    items={displayDevices}
                    hasFab={hasAttendance && managedDevices.length < 100}
                    pendingIds={pendingDeviceIds}
                    onEdit={handleEditDevice}
                    onEmployees={handleDeviceEmployees}
                    onRepair={handleRepairDevice}
                    onDebug={handleDebugDevice}
                    onRestore={handleRestoreDevice}
                    onRemove={handleRemoveDevice}
                />
            )}
        </PageLayout>
    );
}
