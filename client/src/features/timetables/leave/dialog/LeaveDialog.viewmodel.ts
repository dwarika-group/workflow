import { useState, useRef, useEffect, useMemo } from 'react';
import dayjs from 'utils/dayjs';
import type { Employee } from 'providers/EmployeeProvider';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useDialogSourceSync } from 'components';
import { useDateStatusRows } from 'features/timetables/shared/dialog/DateStatusRows';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_NOTE_CHARS } from './LeaveDialog.model';
import type { LeaveDialogProps, LeaveSnapshot, LeaveStatus } from './LeaveDialog.types';

export function useLeaveDialogViewModel({
    isOpen,
    employees,
    existingLeaves,
    initialData,
    singleRow,
    defaultEmployeeId,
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
    | 'closedWeekdays'
    | 'closedDates'
    | 'serverFieldErrors'
    | 'onAdd'
>) {
    const [employee, setEmployee] = useState<Employee | null>(null);
    const [note, setNote] = useState('');
    const takenDates = useMemo(() => {
        if (!employee) return new Set<string>();
        const editingId = singleRow ? initialData?.id : undefined;
        return new Set(
            existingLeaves
                .filter((leave) => leave.employee_id === employee.id && leave.id !== editingId)
                .map((leave) => leave.date),
        );
    }, [employee, existingLeaves, singleRow, initialData]);
    const frozenCalendar = useFrozenWhileOpen({ closedWeekdays, closedDates }, isOpen);
    const frozenSingleRow = useFrozenWhileOpen(singleRow, isOpen);
    const dateRows = useDateStatusRows<LeaveStatus>({
        defaultStatus: 'LEAVE',
        singleRow: frozenSingleRow,
        autoSelectFirstDate: isOpen && !initialData,
        allowClosedDateForStatus: 'ON_DUTY',
        ...frozenCalendar,
        takenDates: useFrozenWhileOpen(takenDates, isOpen),
    });
    const { rowsApi } = dateRows;
    const [errors, setErrors] = useState({ employee: false, note: false });
    const [sharedServerErrors, setSharedServerErrors] = useState<Record<string, string>>({});

    const initialRef = useRef<LeaveSnapshot>({
        employee_id: null,
        note: '',
        rows: [{ dateStr: null, status: 'LEAVE' }],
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
            setEmployee(employees.find((e) => e.id === initialData.employee_id) ?? null);
            setNote(initialData.note);
            rowsApi.setRows(initialData.rows.map((r) => ({ date: dayjs(r.date), status: r.status })));
            setErrors({ employee: false, note: false });
            rowsApi.setRowErrors(initialData.rows.map(() => false));
            initialRef.current = {
                employee_id: initialData.employee_id,
                note: initialData.note,
                rows: initialData.rows.map((r) => ({ dateStr: r.date, status: r.status })),
            };
        } else {
            const preselected = defaultEmployeeId ? (employees.find((e) => e.id === defaultEmployeeId) ?? null) : null;
            setEmployee(preselected);
            setNote('');
            const date = dateRows.resetDefaultRow();
            setErrors({ employee: false, note: false });
            rowsApi.setRowErrors([false]);
            initialRef.current = {
                employee_id: preselected?.id ?? null,
                note: '',
                rows: [{ dateStr: date?.format('YYYY-MM-DD') ?? null, status: 'LEAVE' }],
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
        const newRowErrors = rowsApi.rows.map((row, index) => !dateRows.isValidDateForRow(index, row.date));
        if (Object.values(newErrors).some(Boolean) || newRowErrors.some(Boolean)) {
            setErrors(newErrors);
            rowsApi.setRowErrors(newRowErrors);
            return;
        }
        const now = Date.now();
        onAdd(
            rowsApi.rows.map((r, i) => ({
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
        rows: rowsApi.rows.map((r) => ({ dateStr: r.date?.format('YYYY-MM-DD') ?? null, status: r.status })),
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
