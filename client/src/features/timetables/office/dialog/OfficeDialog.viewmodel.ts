import { useState, useRef, useEffect } from 'react';
import dayjs from 'utils/dayjs';
import { useFrozenWhileOpen } from 'hooks/useFrozenWhileOpen';
import { useDialogSourceSync } from 'components';
import { useDateStatusRows } from 'features/timetables/shared/dialog/DateStatusRows';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_NOTE_CHARS } from './OfficeDialog.model';
import type { OfficeDialogProps, OfficeSnapshot } from './OfficeDialog.types';
import type { CustomTimetableStatus } from 'features/timetables/shared/utility/types';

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
    const frozenCalendar = useFrozenWhileOpen({ closedWeekdays, closedDates }, isOpen);
    const frozenSingleRow = useFrozenWhileOpen(singleRow, isOpen);
    const dateRows = useDateStatusRows<CustomTimetableStatus>({
        defaultStatus: 'CLOSED',
        singleRow: frozenSingleRow,
        autoSelectFirstDate: isOpen && !initialData,
        ...frozenCalendar,
    });
    const { rowsApi } = dateRows;
    const [noteError, setNoteError] = useState(false);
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
            const date = dateRows.resetDefaultRow();
            setNoteError(false);
            rowsApi.setRowErrors([false]);
            initialRef.current = {
                note: '',
                rows: [{ dateStr: date?.format('YYYY-MM-DD') ?? null, status: 'CLOSED' }],
            };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        dateRows.loadRowServerErrors(flat);
        setNoteServerError(flat.note);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const handleConfirm = () => {
        const newNoteError = note.trim().length < MIN_NOTE_CHARS;
        const newRowErrors = rowsApi.rows.map((row, index) => !dateRows.isValidDateForRow(index, row.date));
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
        dateRows,
        noteError,
        setNoteError,
        noteServerError,
        setNoteServerError,
        initialRef,
        currentSnapshot,
        handleConfirm,
    };
}
