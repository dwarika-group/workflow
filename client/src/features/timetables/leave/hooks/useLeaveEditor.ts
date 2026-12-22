import { useEffect } from 'react';
import { useIdSet } from 'hooks/useIdSet';
import { enqueueUndoable, useToastContext } from 'providers/ToastProvider';
import { useCalendarContext } from 'providers/CalendarProvider';
import { TIMETABLE_STORE } from 'providers/CalendarProvider/CalendarProvider.cache';
import { useAuthContext } from 'providers/AuthProvider';
import { serverFieldErrorsOf, useDialog } from 'components';
import { TimetableService } from 'features/timetables/shared/service/TimetableService';
import type { LeaveItem, EmployeeLeave } from 'features/timetables/shared/utility/types';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import { toLeaveDialogData } from 'features/timetables/leave/dialog/LeaveDialog.model';
import { replaceById, restoreById, settleTempItems } from 'utils/pagination';

export interface LeaveDialogInstance {
    modifyId: string | null;
    initialData?: LeaveFormData;
    forceEnable: boolean;
    serverErrors?: Record<string, string[]>;
}

export function useLeaveEditor() {
    const { enqueue } = useToastContext();
    const { user } = useAuthContext();
    const { leaves, setLeaves, pendingTempLeaveIdsRef, subscribeLeaveCreated } = useCalendarContext();
    const pendingLeaveAdd = useIdSet();
    const leaveDialog = useDialog<LeaveDialogInstance>();

    useEffect(() => {
        return subscribeLeaveCreated((_leave, tempId) => {
            if (!tempId) return;
            pendingLeaveAdd.remove(tempId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subscribeLeaveCreated]);

    const leaveDialogDataOf = ({ modifyId, initialData, forceEnable }: LeaveDialogInstance) => {
        const leave = modifyId && !forceEnable ? leaves.find((l) => l.id === modifyId) : undefined;
        return leave ? toLeaveDialogData(leave) : initialData;
    };

    const openCreateLeave = () => leaveDialog.open({ modifyId: null, forceEnable: false });

    const handleAddLeave = (entries: EmployeeLeave[], close: () => void) => {
        if (entries.length === 0) return;
        close();

        const now = Date.now();
        const tempItems: LeaveItem[] = entries.map((entry, i) => ({
            id: `temp_leave_${now + i}`,
            date: entry.date,
            note: entry.note,
            status: entry.status,
            employee_id: entry.employee_id,
        }));
        const tempIds = tempItems.map((t) => t.id);

        setLeaves((prev) => [...tempItems, ...prev]);
        pendingLeaveAdd.addMany(tempIds);
        let queued = false;

        enqueueUndoable(enqueue, {
            message: `${entries.length === 1 ? 'Leave' : 'Leaves'} will be created`,
            failure: 'Failed to create leave',
            commit: () => {
                pendingTempLeaveIdsRef.current.push(...tempIds);
                return TimetableService.createLeave(
                    entries.map((l) => ({
                        employee_id: l.employee_id,
                        note: l.note,
                        date: l.date,
                        status: l.status,
                    })),
                    tempIds,
                );
            },
            onSuccess: (created) => {
                if (created === undefined) {
                    queued = true;
                    return;
                }
                setLeaves((prev) =>
                    created ? settleTempItems(prev, tempIds, created) : prev.filter((l) => !tempIds.includes(l.id)),
                );
            },
            revert: () => setLeaves((prev) => prev.filter((l) => !tempIds.includes(l.id))),
            settle: () => {
                if (queued) return;
                pendingLeaveAdd.removeMany(tempIds);
                pendingTempLeaveIdsRef.current = pendingTempLeaveIdsRef.current.filter((id) => !tempIds.includes(id));
            },
            reopen: (error) =>
                leaveDialog.open({
                    modifyId: null,
                    forceEnable: true,
                    initialData: {
                        employee_id: entries[0].employee_id,
                        note: entries[0].note,
                        rows: entries.map((e) => ({ date: e.date, status: e.status })),
                    },
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleModifyLeave = (id: string) => {
        const leave = leaves.find((l) => l.id === id);
        if (!leave) return;
        leaveDialog.open({ modifyId: id, initialData: toLeaveDialogData(leave), forceEnable: false });
    };

    const handleUpdateLeave = (entries: EmployeeLeave[], id: string, close: () => void) => {
        if (entries.length === 0) return;
        const entry = entries[0];
        close();

        const prev = leaves.find((l) => l.id === id);
        if (!prev) return;
        const updated: LeaveItem = {
            ...prev,
            date: entry.date,
            note: entry.note,
            status: entry.status,
            employee_id: entry.employee_id,
        };
        setLeaves((ls) => ls.map((l) => (l.id === id ? updated : l)));
        pendingLeaveAdd.add(id);

        enqueueUndoable(enqueue, {
            message: 'Leave will be updated',
            failure: 'Failed to update leave',
            pending: [{ employeeId: user?.id, store: TIMETABLE_STORE.leave, ids: [id] }],
            commit: () =>
                TimetableService.updateLeave(id, {
                    employee_id: entry.employee_id,
                    note: entry.note,
                    date: entry.date,
                    status: entry.status,
                }),
            onSuccess: (leave) => {
                if (leave === undefined) return;
                setLeaves((ls) => (leave ? replaceById(ls, leave) : ls.filter((l) => l.id !== id)));
            },
            revert: () => setLeaves((ls) => replaceById(ls, prev)),
            settle: () => pendingLeaveAdd.remove(id),
            reopen: (error) =>
                leaveDialog.open({
                    modifyId: id,
                    forceEnable: true,
                    initialData: {
                        id,
                        employee_id: entry.employee_id,
                        note: entry.note,
                        rows: [{ date: entry.date, status: entry.status }],
                    },
                    serverErrors: serverFieldErrorsOf(error),
                }),
        });
    };

    const handleRemoveLeave = (id: string) => {
        const index = leaves.findIndex((l) => l.id === id);
        const previous = leaves[index];
        if (!previous) return;

        setLeaves((ls) => ls.filter((l) => l.id !== id));

        enqueueUndoable(enqueue, {
            message: 'Leave will be removed',
            failure: 'Failed to remove leave',
            commit: () => TimetableService.withdrawLeave(id),
            pending: [{ employeeId: user?.id, store: TIMETABLE_STORE.leave, ids: [id] }],
            revert: () => setLeaves((ls) => restoreById(ls, previous, index)),
        });
    };

    const handleSaveLeave = (entries: EmployeeLeave[], instance: LeaveDialogInstance, close: () => void) =>
        instance.modifyId ? handleUpdateLeave(entries, instance.modifyId, close) : handleAddLeave(entries, close);

    return {
        leaveDialog,
        leaveDialogDataOf,
        openCreateLeave,
        pendingLeaveAddIds: pendingLeaveAdd.ids,
        handleSaveLeave,
        handleModifyLeave,
        handleRemoveLeave,
    };
}
