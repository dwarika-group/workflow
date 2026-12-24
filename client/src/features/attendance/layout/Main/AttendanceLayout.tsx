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
import { AttendanceAveragesCard, ConfirmDialog, DialogInstances } from 'components';
import { FilterDialog } from 'features/attendance/records/dialog/Filter';
import { DeviceDialog } from 'features/attendance/devices/dialog/Device';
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
        handleDeviceConfirm,
        pendingDeviceIds,
        handleRemoveDevice,
        removeConfirm,
        handleConfirmRemove,
        deviceDialog,
        liveDeviceOf,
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
        employee,
        animKey,
        monthLabel,
        handleDownload,
        rows,
        displayRows,
        attendanceSummary,
        averages,
        displayDevices,
        deviceServerPage,
        devicePaginationResetKey,
    } = useAttendanceLayoutViewModel();
    const canAddDevice = hasAttendance;

    return (
        <PageLayout
            placeholder={{ ...placeholder, vector: <EmptyVector /> }}
            disableScroll
            fab={{
                show: tab === 'DEVICES' ? canAddDevice : hasAttendance,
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
                    <DialogInstances of={removeConfirm}>
                        {(id, { isOpen, close }) => (
                            <ConfirmDialog
                                isOpen={isOpen}
                                itemPresent={hasDialogItem(displayDevices, id)}
                                description="Do you really want to remove this device?"
                                onCancel={close}
                                onConfirm={() => handleConfirmRemove(id, close)}
                            />
                        )}
                    </DialogInstances>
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
                    <DialogInstances of={deviceDialog} live={liveDeviceOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={!instance.item || displayDevices.some(({ id }) => id === instance.item?.id)}
                            >
                                <DeviceDialog
                                    isOpen={hasWriteAccess && isOpen}
                                    mode={instance.mode}
                                    initialData={live}
                                    initialCreateData={instance.createData}
                                    initialScreensaverFiles={instance.pendingScreensaverFiles}
                                    forceEnable={instance.forceEnable}
                                    serverFieldErrors={instance.serverErrors}
                                    onConfirm={(payload) => handleDeviceConfirm(instance, close, payload)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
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
                    resetKey={devicePaginationResetKey}
                    serverPage={deviceServerPage}
                    hasFab={canAddDevice}
                    pendingIds={pendingDeviceIds}
                    onEdit={handleEditDevice}
                    onRemove={handleRemoveDevice}
                />
            )}
        </PageLayout>
    );
}
