import { useState, useRef, useEffect, useMemo } from 'react';
import dayjs from 'utils/dayjs';
import type { Employee } from 'providers/EmployeeProvider';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useDialogSourceSync } from 'components';
import { useDateStatusRows } from 'features/timetables/shared/dialog/DateStatusRows';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { blocksLeaveStatus, MIN_NOTE_CHARS } from './LeaveDialog.model';
import type { LeaveDialogProps, LeaveSnapshot, LeaveStatus } from './LeaveDialog.types';

export function useLeaveDialogViewModel({
    isOpen,
    employees,
    existingLeaves,
    initialData,
    singleRow,
    defaultEmployeeId,
    lockEmployee,
    closedWeekdays,
    closedDates,
    serverFieldErrors,
    onAdd,
}: Pick<
    LeaveDialogProps,
    | 'isOpen'
    | 'employees'
    | 'existingLeaves'
    | 'initialData'
    | 'singleRow'
    | 'defaultEmployeeId'
    | 'lockEmployee'
    | 'closedWeekdays'
    | 'closedDates'
    | 'serverFieldErrors'
    | 'onAdd'
>) {
    const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>();
    const employeeId = lockEmployee || selectedEmployeeId === undefined ? defaultEmployeeId : selectedEmployeeId;
    const employee = employees.find((candidate) => candidate.id === employeeId) ?? null;
    const setEmployee = (value: Employee | null) => setSelectedEmployeeId(value?.id ?? null);
    const [note, setNote] = useState('');
    const employeeLeaves = useMemo(() => {
        if (!employee) return [];
        const editingId = singleRow ? initialData?.id : undefined;
        return existingLeaves.filter((leave) => leave.employee_id === employee.id && leave.id !== editingId);
    }, [employee, existingLeaves, singleRow, initialData]);
    const frozenLeaves = useFrozenWhileOpen(employeeLeaves, isOpen);
    const frozenCalendar = useFrozenWhileOpen({ closedWeekdays, closedDates }, isOpen);
    const frozenSingleRow = useFrozenWhileOpen(singleRow, isOpen);
    const dateRows = useDateStatusRows<LeaveStatus>({
        defaultStatus: 'LEAVE',
        singleRow: frozenSingleRow,
        singleDateSelection: true,
        allowClosedDateForStatus: 'ON_DUTY',
        ...frozenCalendar,
        isDateTaken: (date, status) =>
            frozenLeaves.some(
                (leave) =>
                    leave.date === date &&
                    (blocksLeaveStatus(leave.status, status) ||
                        (status === 'ON_DUTY' && leave.status === status && leave.note === note.trim())),
            ),
        blocksLaterRow: (existing, incoming) =>
            blocksLeaveStatus(existing, incoming) || (incoming === 'ON_DUTY' && existing === incoming),
    });
    const { rowsApi } = dateRows;
    const [errors, setErrors] = useState({ employee: false, note: false });
    const [sharedServerErrors, setSharedServerErrors] = useState<Record<string, string>>({});

    const initialRef = useRef<LeaveSnapshot>({
        employee_id: null,
        note: '',
        rows: [],
    });
    const dirtyCheckRef = useRef<() => boolean>(() => false);
    const syncVersion = useDialogSourceSync({
        isOpen,
        source: initialData ?? null,
        isDirty: () => dirtyCheckRef.current(),
    });
    useEffect(() => {
        if (!isOpen) return;
        if (initialData) {
            setSelectedEmployeeId(initialData.employee_id);
            setNote(initialData.note);
            dateRows.loadRows(initialData.rows.map((r) => ({ date: dayjs(r.date), status: r.status })));
            setErrors({ employee: false, note: false });
            initialRef.current = {
                employee_id: initialData.employee_id,
                note: initialData.note,
                rows: initialData.rows.map((r) => ({ dateStr: r.date, status: r.status })),
            };
        } else {
            setSelectedEmployeeId(undefined);
            setNote('');
            dateRows.loadRows([]);
            setErrors({ employee: false, note: false });
            initialRef.current = {
                employee_id: defaultEmployeeId ?? null,
                note: '',
                rows: [],
            };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        dateRows.loadRowServerErrors(flat);
        setSharedServerErrors({
            ...(flat.employee_id ? { employee_id: flat.employee_id } : {}),
            ...(flat.note ? { note: flat.note } : {}),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const clearSharedServerError = (field: 'employee_id' | 'note') =>
        setSharedServerErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const handleConfirm = () => {
        const newErrors = { employee: !employee, note: note.trim().length < MIN_NOTE_CHARS };
        const newRowErrors = dateRows.entries.map((row, index) => !dateRows.isValidDateForRow(index, row.date));
        if (Object.values(newErrors).some(Boolean) || dateRows.entries.length === 0 || newRowErrors.some(Boolean)) {
            setErrors(newErrors);
            rowsApi.setRowErrors(singleRow ? newRowErrors : [...newRowErrors, false]);
            return;
        }
        const now = Date.now();
        onAdd(
            dateRows.entries.map((r, i) => ({
                id: `el-${now + i}`,
                employee_id: employee!.id,
                note: note.trim(),
                date: r.date!.format('YYYY-MM-DD'),
                status: r.status,
            })),
        );
    };

    const currentSnapshot: LeaveSnapshot = {
        employee_id: employee?.id ?? null,
        note,
        rows: dateRows.entries.map((r) => ({ dateStr: r.date?.format('YYYY-MM-DD') ?? null, status: r.status })),
    };
    dirtyCheckRef.current = () => JSON.stringify(currentSnapshot) !== JSON.stringify(initialRef.current);

    return {
        employee,
        setEmployee,
        note,
        setNote,
        dateRows,
        errors,
        setErrors,
        sharedServerErrors,
        clearSharedServerError,
        initialRef,
        currentSnapshot,
        handleConfirm,
    };
}
