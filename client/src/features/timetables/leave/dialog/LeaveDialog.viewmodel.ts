import { useState, useRef, useEffect, useMemo } from 'react';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import type { Employee } from 'providers/EmployeeProvider';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_NOTE_CHARS } from './LeaveDialog.model';
import type { LeaveDialogProps, LeaveRow, LeaveSnapshot, LeaveStatus } from './LeaveDialog.types';

function extractRowErrors(flat: Record<string, string>, singleRow: boolean): Record<number, Record<string, string>> {
    const rows: Record<number, Record<string, string>> = {};
    for (const [path, message] of Object.entries(flat)) {
        const [indexStr, ...rest] = path.split('.');
        if (indexStr && /^\d+$/.test(indexStr)) {
            (rows[Number(indexStr)] ??= {})[rest.join('.')] = message;
        } else if (singleRow && (path === 'date' || path === 'status')) {
            (rows[0] ??= {})[path] = message;
        }
    }
    return rows;
}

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
    const rowsApi = useContentDialogRows<LeaveRow>({
        createRow: () => ({ date: null, status: 'LEAVE' }),
        isRowValid: (row) => row.date !== null,
        canAddOnEnter: !singleRow,
    });
    const [errors, setErrors] = useState({ employee: false, note: false });
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});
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
    const takenDates = useMemo(() => {
        if (!employee) return new Set<string>();
        return new Set(existingLeaves.filter((l) => l.employee_id === employee.id).map((l) => l.date));
    }, [employee, existingLeaves]);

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
            rowsApi.setRows([{ date: null, status: 'LEAVE' }]);
            setErrors({ employee: false, note: false });
            rowsApi.setRowErrors([false]);
            initialRef.current = {
                employee_id: preselected?.id ?? null,
                note: '',
                rows: [{ dateStr: null, status: 'LEAVE' }],
            };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        setRowServerErrors(extractRowErrors(flat, !!singleRow));
        setSharedServerErrors({
            ...(flat.employee_id ? { employee_id: flat.employee_id } : {}),
            ...(flat.note ? { note: flat.note } : {}),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
            return next;
        });

    const clearSharedServerError = (field: 'employee_id' | 'note') =>
        setSharedServerErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const handleRemoveRow = (index: number) => {
        rowsApi.removeRow(index);
    };

    const handleDateChange = (index: number, value: Dayjs | null) => {
        rowsApi.updateRow(index, { date: value });
        if (rowsApi.rowErrors[index] && value)
            rowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
        if (value && index === rowsApi.rows.length - 1) rowsApi.addRow();
    };

    const handleStatusChange = (index: number, value: LeaveStatus) => {
        rowsApi.updateRow(index, { status: value });
        clearRowServerError(index);
    };

    const shouldDisableDateForRow = (index: number, day: Dayjs) => {
        const dateStr = day.format('YYYY-MM-DD');
        return (
            (closedWeekdays?.has(day.day()) ?? false) ||
            (closedDates?.has(dateStr) ?? false) ||
            takenDates.has(dateStr) ||
            rowsApi.rows.some((r, i) => i !== index && r.date !== null && r.date.format('YYYY-MM-DD') === dateStr)
        );
    };

    const handleConfirm = () => {
        const newErrors = { employee: !employee, note: note.trim().length < MIN_NOTE_CHARS };
        const newRowErrors = rowsApi.rows.map((r) => !r.date);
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
        rowsApi,
        errors,
        setErrors,
        rowServerErrors,
        sharedServerErrors,
        clearSharedServerError,
        initialRef,
        currentSnapshot,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        shouldDisableDateForRow,
        handleConfirm,
    };
}
