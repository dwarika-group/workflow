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
        singleDateSelection: true,
        ...frozenCalendar,
    });
    const { rowsApi } = dateRows;
    const [noteError, setNoteError] = useState(false);
    const [noteServerError, setNoteServerError] = useState<string | undefined>(undefined);

    const initialRef = useRef<OfficeSnapshot>({ note: '', rows: [] });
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
            dateRows.loadRows(
                initialData.rows.map((r) => ({
                    date: r.date ? dayjs(r.date) : null,
                    status: r.status,
                })),
            );
            setNoteError(false);
            initialRef.current = {
                note: initialData.note,
                rows: initialData.rows.map((r) => ({ dateStr: r.date ?? null, status: r.status })),
            };
        } else {
            setNote('');
            dateRows.loadRows([]);
            setNoteError(false);
            initialRef.current = {
                note: '',
                rows: [],
            };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        dateRows.loadRowServerErrors(flat);
        setNoteServerError(flat.note);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const handleConfirm = () => {
        const newNoteError = note.trim().length < MIN_NOTE_CHARS;
        const newRowErrors = dateRows.entries.map((row, index) => !dateRows.isValidDateForRow(index, row.date));
        if (newNoteError || dateRows.entries.length === 0 || newRowErrors.some(Boolean)) {
            setNoteError(newNoteError);
            rowsApi.setRowErrors(singleRow ? newRowErrors : [...newRowErrors, false]);
            return;
        }
        const now = Date.now();
        onAdd(
            dateRows.entries.map((r, i) => ({
                id: `ch-${now + i}`,
                note: note.trim(),
                date: r.date!.format('YYYY-MM-DD'),
                status: r.status,
            })),
        );
    };

    const currentSnapshot: OfficeSnapshot = {
        note,
        rows: dateRows.entries.map((r) => ({ dateStr: r.date?.format('YYYY-MM-DD') ?? null, status: r.status })),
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
