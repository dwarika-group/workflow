import { useState, useEffect, useMemo } from 'react';
import { useIdSet } from 'hooks/useIdSet';
import { useToastContext } from 'providers/ToastProvider';
import { useCalendarContext } from 'providers/CalendarProvider';
import type { ContentDialogServerErrors } from 'components';
import { TimetableService } from 'features/timetables/shared/service/TimetableService';
import type { LeaveItem, EmployeeLeave } from 'features/timetables/shared/utility/types';
import type { LeaveFormData } from 'features/timetables/leave/dialog';
import { toLeaveDialogData } from 'features/timetables/leave/dialog/LeaveDialog.model';

export function useLeaveEditor(serverErrors?: ContentDialogServerErrors) {
    const { enqueue } = useToastContext();
    const { leaves, setLeaves, pendingTempLeaveIdsRef, subscribeLeaveCreated } = useCalendarContext();
    const pendingLeaveAdd = useIdSet();
    const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
    const [leaveDialogInitialData, setLeaveDialogInitialData] = useState<LeaveFormData | undefined>(undefined);
    const [leaveModifyId, setLeaveModifyId] = useState<string | null>(null);
    const [leaveForceEnable, setLeaveForceEnable] = useState(false);

    useEffect(() => {
        return subscribeLeaveCreated((_leave, tempId) => {
            if (!tempId) return;
            pendingLeaveAdd.remove(tempId);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [subscribeLeaveCreated]);

    const liveLeaveDialogInitialData = useMemo(() => {
        if (!leaveDialogOpen || !leaveModifyId || leaveForceEnable) return leaveDialogInitialData;
        const leave = leaves.find((l) => l.id === leaveModifyId);
        return leave ? toLeaveDialogData(leave) : leaveDialogInitialData;
    }, [leaveDialogOpen, leaveModifyId, leaveForceEnable, leaves, leaveDialogInitialData]);

    const failureMessage = (e: unknown, fallback: string) =>
        serverErrors && e instanceof Error ? e.message : fallback;

    const handleAddLeave = (entries: EmployeeLeave[]) => {
        if (entries.length === 0) return;
        setLeaveDialogOpen(false);
        setLeaveDialogInitialData(undefined);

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

        enqueue({
            message: `${entries.length === 1 ? 'Leave' : 'Leaves'} will be created`,
            undo: true,
            onCommit: async () => {
                pendingTempLeaveIdsRef.current.push(...tempIds);
                try {
                    await TimetableService.createLeave(
                        entries.map((l) => ({
                            employee_id: l.employee_id,
                            note: l.note,
                            date: l.date,
                            status: l.status,
                        })),
                    );
                } catch (e) {
                    setLeaves((prev) => prev.filter((l) => !tempIds.includes(l.id)));
                    pendingLeaveAdd.removeMany(tempIds);
                    pendingTempLeaveIdsRef.current = pendingTempLeaveIdsRef.current.filter(
                        (id) => !tempIds.includes(id),
                    );
                    serverErrors?.captureFailure(e);
                    enqueue({ message: failureMessage(e, 'Failed to create leave'), immediate: true });
                    throw e;
                }
            },
            onUndo: () => {
                setLeaves((prev) => prev.filter((l) => !tempIds.includes(l.id)));
                pendingLeaveAdd.removeMany(tempIds);
            },
            restore: () => {
                setLeaveDialogInitialData({
                    employee_id: entries[0].employee_id,
                    note: entries[0].note,
                    rows: entries.map((e) => ({ date: e.date, status: e.status })),
                });
                setLeaveDialogOpen(true);
                setLeaveForceEnable(true);
                serverErrors?.restore();
            },
        });
    };

    const handleModifyLeave = (id: string) => {
        const leave = leaves.find((l) => l.id === id);
        if (!leave) return;
        setLeaveModifyId(id);
        setLeaveDialogInitialData(toLeaveDialogData(leave));
        setLeaveDialogOpen(true);
        setLeaveForceEnable(false);
        serverErrors?.clear();
    };

    const handleUpdateLeave = (entries: EmployeeLeave[]) => {
        if (entries.length === 0 || !leaveModifyId) return;
        const id = leaveModifyId;
        const entry = entries[0];
        setLeaveModifyId(null);
        setLeaveDialogOpen(false);
        setLeaveDialogInitialData(undefined);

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

        enqueue({
            message: 'Leave will be updated',
            undo: true,
            onCommit: async () => {
                try {
                    await TimetableService.updateLeave(id, {
                        employee_id: entry.employee_id,
                        note: entry.note,
                        date: entry.date,
                        status: entry.status,
                    });
                } catch (e) {
                    setLeaves((ls) => ls.map((l) => (l.id === id ? prev : l)));
                    serverErrors?.captureFailure(e);
                    enqueue({ message: failureMessage(e, 'Failed to update leave'), immediate: true });
                    throw e;
                } finally {
                    pendingLeaveAdd.remove(id);
                }
            },
            onUndo: () => {
                setLeaves((ls) => ls.map((l) => (l.id === id ? prev : l)));
                pendingLeaveAdd.remove(id);
            },
            restore: () => {
                setLeaveModifyId(id);
                setLeaveDialogInitialData({
                    employee_id: entry.employee_id,
                    note: entry.note,
                    rows: [{ date: entry.date, status: entry.status }],
                });
                setLeaveDialogOpen(true);
                setLeaveForceEnable(true);
                serverErrors?.restore();
            },
        });
    };

    const handleRemoveLeave = (id: string) => {
        const previous = leaves.find((l) => l.id === id);
        if (!previous) return;
        const restore = () => setLeaves((ls) => (ls.some((l) => l.id === id) ? ls : [previous, ...ls]));

        setLeaves((ls) => ls.filter((l) => l.id !== id));

        enqueue({
            message: 'Leave will be removed',
            undo: true,
            onCommit: () =>
                TimetableService.withdrawLeave(id).catch((e) => {
                    restore();
                    enqueue({
                        message: e instanceof Error ? e.message : 'Failed to withdraw leave',
                        immediate: true,
                    });
                    throw e;
                }),
            onUndo: restore,
        });
    };

    return {
        leaveDialogOpen,
        setLeaveDialogOpen,
        leaveDialogInitialData,
        setLeaveDialogInitialData,
        liveLeaveDialogInitialData,
        leaveModifyId,
        setLeaveModifyId,
        leaveForceEnable,
        setLeaveForceEnable,
        pendingLeaveAddIds: pendingLeaveAdd.ids,
        handleAddLeave,
        handleModifyLeave,
        handleUpdateLeave,
        handleRemoveLeave,
    };
}
