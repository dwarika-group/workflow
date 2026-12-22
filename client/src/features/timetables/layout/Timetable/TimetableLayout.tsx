import { DialogInstances } from 'components';
import { DialogItemScope } from 'components/Dialog/DialogItemScope';
import { PageLayout } from 'layouts/PageLayout';
import EmptyVector from 'features/timetables/shared/vector/EmptyVector';
import { getVisibleWeekDays } from 'features/timetables/weeks/record/WeeksItemRecord.model';
import { WeeksItemRecord } from 'features/timetables/weeks/record';
import { PublicItemRecord } from 'features/timetables/holiday/record';
import { OfficeItemRecord } from 'features/timetables/office/record';
import { LeaveItemRecord } from 'features/timetables/leave/record';
import { OfficeDialog } from 'features/timetables/office/dialog';
import { LeaveDialog } from 'features/timetables/leave/dialog';
import { TimetableDialog } from 'features/timetables/shared/dialog/Timetable';
import { TABS } from './TimetableLayout.model';
import { useTimetableLayoutViewModel } from './TimetableLayout.viewmodel';

export default function TimetableLayout() {
    const {
        canWrite,
        writeLocked,
        tab,
        setTab,
        query,
        employeeRecords,
        currentEmployeeId,
        closedDates,
        closedWeekdays,
        weekSchedule,
        leaves,
        pendingClosureAddIds,
        pendingLeaveAddIds,
        pendingWeekIds,
        weekDescending,
        pendingHolidayIds,
        weekDialog,
        holidayDialog,
        closureDialog,
        weekStatusOf,
        holidayStatusOf,
        closureDialogPropsOf,
        handleSaveClosure,
        leaveDialog,
        leaveDialogDataOf,
        openCreateLeave,
        handleSaveLeave,
        filteredHolidays,
        filteredClosures,
        filteredLeaves,
        handleModifyHoliday,
        handleUpdateHoliday,
        handleModifyWeek,
        handleUpdateWeek,
        handleRemoveClosure,
        handleModifyClosure,
        handleRemoveLeave,
        handleModifyLeave,
        placeholder,
        listResetKey,
    } = useTimetableLayoutViewModel();

    return (
        <PageLayout
            placeholder={{ ...placeholder, vector: <EmptyVector /> }}
            disableScroll
            fab={{
                show: (tab === 'LEAVES' || tab === 'CLOSURES') && canWrite,
                disabled: writeLocked,
                tooltip: `Create ${tab === 'CLOSURES' ? 'closure' : 'leave'}`,
                onClick: () =>
                    tab === 'CLOSURES' ? closureDialog.open({ modifyId: null, forceEnable: false }) : openCreateLeave(),
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            overlay={
                <>
                    <DialogInstances of={weekDialog} live={weekStatusOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={
                                    !!weekSchedule &&
                                    getVisibleWeekDays(weekSchedule, query).some(({ key }) => key === instance.day)
                                }
                            >
                                <TimetableDialog
                                    isOpen={isOpen}
                                    title="Modify weeks"
                                    status={live}
                                    forceEnable={instance.forceEnable}
                                    onConfirm={(status) => handleUpdateWeek(status, instance.day, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={holidayDialog} live={holidayStatusOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope present={filteredHolidays.some(({ id }) => id === instance.id)}>
                                <TimetableDialog
                                    isOpen={isOpen}
                                    title="Modify holiday"
                                    status={live}
                                    forceEnable={instance.forceEnable}
                                    onConfirm={(status) => handleUpdateHoliday(status, instance.id, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                    <DialogInstances of={closureDialog} live={closureDialogPropsOf}>
                        {(instance, { isOpen, close, live }) => (
                            <DialogItemScope
                                present={
                                    !instance.modifyId || filteredClosures.some(({ id }) => id === instance.modifyId)
                                }
                            >
                                <OfficeDialog
                                    isOpen={isOpen}
                                    title={instance.modifyId ? 'Modify closure' : undefined}
                                    initialData={live.initialData}
                                    singleRow={instance.modifyId !== null}
                                    forceEnable={instance.forceEnable}
                                    closedWeekdays={closedWeekdays}
                                    closedDates={live.closedDates}
                                    serverFieldErrors={instance.serverErrors}
                                    onAdd={(entries) => handleSaveClosure(entries, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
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
                                    employees={employeeRecords}
                                    defaultEmployeeId={currentEmployeeId}
                                    existingLeaves={leaves}
                                    initialData={live}
                                    singleRow={instance.modifyId !== null}
                                    forceEnable={instance.forceEnable}
                                    closedWeekdays={closedWeekdays}
                                    closedDates={closedDates}
                                    serverFieldErrors={instance.serverErrors}
                                    onAdd={(entries) => handleSaveLeave(entries, instance, close)}
                                    onCancel={close}
                                />
                            </DialogItemScope>
                        )}
                    </DialogInstances>
                </>
            }
        >
            {tab === 'LEAVES' && (
                <LeaveItemRecord
                    items={filteredLeaves}
                    canWrite={canWrite}
                    resetKey={listResetKey}
                    writeLocked={writeLocked}
                    onModify={handleModifyLeave}
                    onRemove={handleRemoveLeave}
                    pendingAddIds={pendingLeaveAddIds}
                />
            )}
            {tab === 'CLOSURES' && (
                <OfficeItemRecord
                    items={filteredClosures}
                    canWrite={canWrite}
                    resetKey={listResetKey}
                    onModify={handleModifyClosure}
                    onRemove={handleRemoveClosure}
                    pendingAddIds={pendingClosureAddIds}
                />
            )}
            {tab === 'HOLIDAYS' && (
                <PublicItemRecord
                    items={filteredHolidays}
                    canWrite={canWrite}
                    resetKey={listResetKey}
                    onModify={handleModifyHoliday}
                    pendingIds={pendingHolidayIds}
                />
            )}
            {tab === 'WEEKS' && weekSchedule && (
                <WeeksItemRecord
                    schedule={weekSchedule}
                    descending={weekDescending}
                    query={query}
                    canWrite={canWrite}
                    resetKey={listResetKey}
                    onModify={handleModifyWeek}
                    pendingIds={pendingWeekIds}
                />
            )}
        </PageLayout>
    );
}
