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
        weeks,
        holidays,
        closedDates,
        closureBlockedDates,
        closedWeekdays,
        weekSchedule,
        leaves,
        pendingClosureAddIds,
        pendingLeaveAddIds,
        pendingWeekIds,
        weekDescending,
        pendingHolidayIds,
        customDialogOpen,
        setCustomDialogOpen,
        setCustomDialogInitialData,
        leaveDialogOpen,
        setLeaveDialogOpen,
        setLeaveDialogInitialData,
        closureServerErrors,
        clearClosureServerErrors,
        leaveServerErrors,
        clearLeaveServerErrors,
        weekModifyDay,
        setWeekModifyDay,
        holidayModifyId,
        setHolidayModifyId,
        weekForceEnable,
        holidayForceEnable,
        closureModifyId,
        setClosureModifyId,
        leaveModifyId,
        setLeaveModifyId,
        setClosureForceEnable,
        setLeaveForceEnable,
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
        closureDialogView,
        leaveDialogView,
        placeholder,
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
                    tab === 'CLOSURES'
                        ? (setClosureModifyId(null),
                          setCustomDialogInitialData(undefined),
                          setCustomDialogOpen(true),
                          setClosureForceEnable(false),
                          clearClosureServerErrors())
                        : (setLeaveModifyId(null),
                          setLeaveDialogInitialData(undefined),
                          setLeaveDialogOpen(true),
                          setLeaveForceEnable(false),
                          clearLeaveServerErrors()),
            }}
            nav={{ tabs: TABS, value: tab, onChange: setTab }}
            overlay={
                <>
                    <DialogItemScope
                        present={
                            !!weekSchedule &&
                            getVisibleWeekDays(weekSchedule, query).some(({ key }) => key === weekModifyDay)
                        }
                    >
                        <TimetableDialog
                            isOpen={weekModifyDay !== null}
                            title="Modify weeks"
                            status={
                                weekModifyDay !== null
                                    ? (weeks.find((w) => w.day === weekModifyDay)?.status ?? 'OPEN')
                                    : 'OPEN'
                            }
                            forceEnable={weekForceEnable}
                            onConfirm={handleUpdateWeek}
                            onCancel={() => setWeekModifyDay(null)}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={filteredHolidays.some(({ id }) => id === holidayModifyId)}>
                        <TimetableDialog
                            isOpen={holidayModifyId !== null}
                            title="Modify holiday"
                            status={holidays.find((h) => h.id === holidayModifyId)?.status ?? 'OPEN'}
                            forceEnable={holidayForceEnable}
                            onConfirm={handleUpdateHoliday}
                            onCancel={() => setHolidayModifyId(null)}
                        />
                    </DialogItemScope>
                    <DialogItemScope
                        present={!closureModifyId || filteredClosures.some(({ id }) => id === closureModifyId)}
                    >
                        <OfficeDialog
                            isOpen={customDialogOpen}
                            title={closureDialogView.title}
                            initialData={closureDialogView.initialData}
                            singleRow={closureDialogView.singleRow}
                            forceEnable={closureDialogView.forceEnable}
                            closedWeekdays={closedWeekdays}
                            closedDates={closureBlockedDates}
                            serverFieldErrors={closureServerErrors}
                            onAdd={closureDialogView.onAdd}
                            onCancel={() => {
                                setClosureModifyId(null);
                                setCustomDialogInitialData(undefined);
                                setCustomDialogOpen(false);
                            }}
                        />
                    </DialogItemScope>
                    <DialogItemScope present={!leaveModifyId || filteredLeaves.some(({ id }) => id === leaveModifyId)}>
                        <LeaveDialog
                            isOpen={leaveDialogOpen}
                            title={leaveDialogView.title}
                            employees={employeeRecords}
                            defaultEmployeeId={currentEmployeeId}
                            existingLeaves={leaves}
                            initialData={leaveDialogView.initialData}
                            singleRow={leaveDialogView.singleRow}
                            forceEnable={leaveDialogView.forceEnable}
                            closedWeekdays={closedWeekdays}
                            closedDates={closedDates}
                            serverFieldErrors={leaveServerErrors}
                            onAdd={leaveDialogView.onAdd}
                            onCancel={() => {
                                setLeaveModifyId(null);
                                setLeaveDialogInitialData(undefined);
                                setLeaveDialogOpen(false);
                            }}
                        />
                    </DialogItemScope>
                </>
            }
        >
            {tab === 'LEAVES' && (
                <LeaveItemRecord
                    items={filteredLeaves}
                    canWrite={canWrite}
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
                    onModify={handleModifyClosure}
                    onRemove={handleRemoveClosure}
                    pendingAddIds={pendingClosureAddIds}
                />
            )}
            {tab === 'HOLIDAYS' && (
                <PublicItemRecord
                    items={filteredHolidays}
                    canWrite={canWrite}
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
                    onModify={handleModifyWeek}
                    pendingIds={pendingWeekIds}
                />
            )}
        </PageLayout>
    );
}
