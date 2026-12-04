import { useState } from 'react';
import type { Dayjs } from 'dayjs';
import dayjs, { getPlanningDateRange } from 'utils/dayjs';
import { useContentDialogRows } from 'components';
import { exceedsRangeCapacity, getAvailableRangeDates, MAX_TIMETABLE_DATES } from './DateStatusRows.model';

export interface DateStatusRow<S extends string> {
    date: Dayjs | null;
    status: S;
}

interface DateStatusRowsOptions<S extends string> {
    defaultStatus: S;
    singleRow?: boolean;
    singleDateSelection?: boolean;
    allowClosedDateForStatus?: S;
    singleEntryStatus?: S;
    closedWeekdays?: Set<number>;
    closedDates?: Set<string>;
    takenDates?: Set<string>;
    isDateTaken?: (date: string, status: S) => boolean;
    blocksLaterRow?: (existing: S, incoming: S) => boolean;
}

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

export function useDateStatusRows<S extends string>({
    defaultStatus,
    singleRow,
    singleDateSelection,
    allowClosedDateForStatus,
    singleEntryStatus,
    closedWeekdays,
    closedDates,
    takenDates,
    isDateTaken,
    blocksLaterRow,
}: DateStatusRowsOptions<S>) {
    const rowsApi = useContentDialogRows<DateStatusRow<S>>({
        createRow: () => ({ date: null, status: defaultStatus }),
        isRowValid: (row) => row.date !== null,
        canAddOnEnter: false,
    });
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});
    const blankRow = { date: null, status: defaultStatus };
    const entries = singleRow ? rowsApi.rows : rowsApi.rows.slice(0, -1);
    const rangeRowIndex = rowsApi.rows.length - 1;
    const allowsRange = (index: number) =>
        !singleDateSelection &&
        !singleRow &&
        index === rangeRowIndex &&
        rowsApi.rows[index]?.status !== singleEntryStatus;
    const canSelectStatus = (index: number, status: S) =>
        status !== singleEntryStatus || !entries.some((row, i) => i !== index && row.status === status);

    const loadRowServerErrors = (flat: Record<string, string>) =>
        setRowServerErrors(extractRowErrors(flat, !!singleRow));

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
            return next;
        });

    const handleRemoveRow = (index: number) => {
        rowsApi.removeRow(index);
        setRowServerErrors((previous) =>
            Object.fromEntries(
                Object.entries(previous).flatMap(([key, errors]) => {
                    const rowIndex = Number(key);
                    return rowIndex === index ? [] : [[rowIndex > index ? rowIndex - 1 : rowIndex, errors]];
                }),
            ),
        );
    };

    const handleStatusChange = (index: number, value: S) => {
        if (!canSelectStatus(index, value)) return;
        rowsApi.updateRow(index, { status: value });
        clearRowServerError(index);
    };

    const isUnavailableDate = (day: Dayjs, status: S) => {
        const dateStr = day.format('YYYY-MM-DD');
        return (
            (takenDates?.has(dateStr) ?? false) ||
            (isDateTaken?.(dateStr, status) ?? false) ||
            (status !== allowClosedDateForStatus &&
                ((closedWeekdays?.has(day.day()) ?? false) || (closedDates?.has(dateStr) ?? false)))
        );
    };
    const shouldDisableDateForRow = (index: number, day: Dayjs) => {
        const status = rowsApi.rows[index]?.status ?? defaultStatus;
        return (
            !canSelectStatus(index, status) ||
            isUnavailableDate(day, status) ||
            rowsApi.rows.some(
                (row, i) =>
                    i !== index &&
                    row.date?.isSame(day, 'day') &&
                    (!blocksLaterRow || (i < index && blocksLaterRow(row.status, status))),
            )
        );
    };

    const today = dayjs().startOf('day');
    const range = getPlanningDateRange(today);
    const planningRange = singleRow ? { ...range, minDate: today } : range;
    const isValidDateForRow = (index: number, day: Dayjs | null) =>
        !!day?.isValid() &&
        !day.isBefore(planningRange.minDate, 'day') &&
        !day.isAfter(planningRange.maxDate, 'day') &&
        !shouldDisableDateForRow(index, day);

    const remainingDates = MAX_TIMETABLE_DATES - entries.length;
    const availablePositions = new Map<string, number>();
    if (allowsRange(rangeRowIndex) && remainingDates > 0) {
        for (let day = planningRange.minDate; !day.isAfter(planningRange.maxDate, 'day'); day = day.add(1, 'day')) {
            const key = day.format('YYYY-MM-DD');
            if (!shouldDisableDateForRow(rangeRowIndex, day)) availablePositions.set(key, availablePositions.size);
        }
    }
    const shouldDisableRangeEnd = (first: Dayjs, last: Dayjs) =>
        exceedsRangeCapacity(first, last, availablePositions, remainingDates);

    const loadRows = (rows: DateStatusRow<S>[]) => {
        const next = singleRow && rows.length ? rows : [...rows, blankRow];
        rowsApi.setRows(next);
        rowsApi.setRowErrors(next.map(() => false));
    };

    const replaceDates = (index: number, dates: Dayjs[]) => {
        const target = rowsApi.rows[index];
        if (!target || dates.length === 0 || dates.length > remainingDates + (target.date ? 1 : 0)) return;
        const ordered = rowsApi.rows
            .flatMap<{ row: DateStatusRow<S>; invalid: boolean; errors?: Record<string, string> }>((row, rowIndex) => {
                if (rowIndex === index) {
                    return dates.map((date) => ({ row: { ...target, date }, invalid: false, errors: undefined }));
                }
                if (!row.date) return [];
                return [{ row, invalid: rowsApi.rowErrors[rowIndex], errors: rowServerErrors[rowIndex] }];
            })
            .sort((a, b) => a.row.date!.diff(b.row.date!));
        const lastIndex = rowsApi.rows.length - 1;
        const nextBlank = index === lastIndex ? blankRow : rowsApi.rows[lastIndex];
        rowsApi.setRows([...ordered.map(({ row }) => row), nextBlank]);
        rowsApi.setRowErrors([...ordered.map(({ invalid }) => invalid), false]);
        setRowServerErrors(
            Object.fromEntries(ordered.flatMap(({ errors }, rowIndex) => (errors ? [[rowIndex, errors]] : []))),
        );
    };

    const handleDateChange = (index: number, value: Dayjs | null) => {
        if (singleRow) {
            rowsApi.updateRow(index, { date: value });
            rowsApi.setRowErrors([false]);
            clearRowServerError(index);
        } else if (value && isValidDateForRow(index, value)) {
            replaceDates(index, [value]);
        }
    };

    const handleRangeChange = (index: number, first: Dayjs, last: Dayjs) => {
        if (!allowsRange(index) || shouldDisableRangeEnd(first, last)) return;
        const dates = getAvailableRangeDates(first, last, (day) => isValidDateForRow(index, day));
        replaceDates(index, dates);
    };

    return {
        rowsApi,
        rowServerErrors,
        loadRowServerErrors,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        loadRows,
        handleRangeChange,
        entries,
        singleDateSelection,
        allowsRange,
        canSelectStatus,
        remainingDates,
        shouldDisableRangeEnd,
        shouldDisableDateForRow,
        planningRange,
        isValidDateForRow,
    };
}

export type DateStatusRowsState<S extends string> = ReturnType<typeof useDateStatusRows<S>>;
