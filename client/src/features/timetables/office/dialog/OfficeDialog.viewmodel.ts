import { useState, useRef, useEffect } from 'react';
import dayjs from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_NOTE_CHARS } from './OfficeDialog.model';
import type { OfficeDialogProps, OfficeRow, OfficeSnapshot } from './OfficeDialog.types';
import type { CustomTimetableStatus } from 'features/timetables/shared/utility/types';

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

export function useOfficeDialogViewModel({
    isOpen,
    initialData,
    singleRow,
    closedWeekdays,
    closedDates,
    serverFieldErrors,
    onAdd,
}: Pick<
    OfficeDialogProps,
    'isOpen' | 'initialData' | 'singleRow' | 'closedWeekdays' | 'closedDates' | 'serverFieldErrors' | 'onAdd'
>) {
    const [note, setNote] = useState('');
    const rowsApi = useContentDialogRows<OfficeRow>({
        createRow: () => ({ date: null, status: 'CLOSED' }),
        isRowValid: (row) => row.date !== null,
        canAddOnEnter: !singleRow,
    });
    const [noteError, setNoteError] = useState(false);
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});
    const [noteServerError, setNoteServerError] = useState<string | undefined>(undefined);

    const initialRef = useRef<OfficeSnapshot>({ note: '', rows: [{ dateStr: null, status: 'CLOSED' }] });
    const dirtyCheckRef = useRef<() => boolean>(() => false);
    const syncVersion = useDialogSourceSync({
        isOpen,
        source: initialData ?? null,
        isDirty: () => dirtyCheckRef.current(),
    });

    useEffect(() => {
        if (!isOpen) return;
        if (initialData) {
            setNote(initialData.note);
            rowsApi.setRows(
                initialData.rows.map((r) => ({
                    date: r.date ? dayjs(r.date) : null,
                    status: r.status,
                })),
            );
            setNoteError(false);
            rowsApi.setRowErrors(initialData.rows.map(() => false));
            initialRef.current = {
                note: initialData.note,
                rows: initialData.rows.map((r) => ({ dateStr: r.date ?? null, status: r.status })),
            };
        } else {
            setNote('');
            rowsApi.setRows([{ date: null, status: 'CLOSED' }]);
            setNoteError(false);
            rowsApi.setRowErrors([false]);
            initialRef.current = { note: '', rows: [{ dateStr: null, status: 'CLOSED' }] };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        setRowServerErrors(extractRowErrors(flat, !!singleRow));
        setNoteServerError(flat.note);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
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

    const handleStatusChange = (index: number, value: CustomTimetableStatus) => {
        rowsApi.updateRow(index, { status: value });
        clearRowServerError(index);
    };

    const shouldDisableDateForRow = (index: number, day: Dayjs) => {
        const dateStr = day.format('YYYY-MM-DD');
        return (
            (closedWeekdays?.has(day.day()) ?? false) ||
            (closedDates?.has(dateStr) ?? false) ||
            rowsApi.rows.some((r, i) => i !== index && r.date !== null && r.date.format('YYYY-MM-DD') === dateStr)
        );
    };

    const handleConfirm = () => {
        const newNoteError = note.trim().length < MIN_NOTE_CHARS;
        const newRowErrors = rowsApi.rows.map((r) => !r.date);
        if (newNoteError || newRowErrors.some(Boolean)) {
            setNoteError(newNoteError);
            rowsApi.setRowErrors(newRowErrors);
            return;
        }
        const now = Date.now();
        onAdd(
            rowsApi.rows.map((r, i) => ({
                id: `ch-${now + i}`,
                note: note.trim(),
                date: r.date!.format('YYYY-MM-DD'),
                status: r.status,
            })),
        );
    };

    const currentSnapshot: OfficeSnapshot = {
        note,
        rows: rowsApi.rows.map((r) => ({ dateStr: r.date?.format('YYYY-MM-DD') ?? null, status: r.status })),
    };
    dirtyCheckRef.current = () => JSON.stringify(currentSnapshot) !== JSON.stringify(initialRef.current);

    return {
        note,
        setNote,
        rowsApi,
        noteError,
        setNoteError,
        rowServerErrors,
        noteServerError,
        setNoteServerError,
        initialRef,
        currentSnapshot,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        shouldDisableDateForRow,
        handleConfirm,
    };
}
