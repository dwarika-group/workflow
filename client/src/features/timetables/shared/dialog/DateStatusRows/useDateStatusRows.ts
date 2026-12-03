import { useState } from 'react';
import type { Dayjs } from 'dayjs';
import dayjs, { getPlanningDateRange } from 'utils/dayjs';
import { useContentDialogRows } from 'components';

export interface DateStatusRow<S extends string> {
    date: Dayjs | null;
    status: S;
}

interface DateStatusRowsOptions<S extends string> {
    defaultStatus: S;
    singleRow?: boolean;
    closedWeekdays?: Set<number>;
    closedDates?: Set<string>;
    takenDates?: Set<string>;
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
    closedWeekdays,
    closedDates,
    takenDates,
}: DateStatusRowsOptions<S>) {
    const rowsApi = useContentDialogRows<DateStatusRow<S>>({
        createRow: () => ({ date: null, status: defaultStatus }),
        isRowValid: (row) => row.date !== null,
        canAddOnEnter: !singleRow,
    });
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});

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
    };

    const handleDateChange = (index: number, value: Dayjs | null) => {
        rowsApi.updateRow(index, { date: value });
        if (rowsApi.rowErrors[index] && value)
            rowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
        if (value && index === rowsApi.rows.length - 1) rowsApi.addRow();
    };

    const handleStatusChange = (index: number, value: S) => {
        rowsApi.updateRow(index, { status: value });
        clearRowServerError(index);
    };

    const isUnavailableDate = (day: Dayjs) => {
        const dateStr = day.format('YYYY-MM-DD');
        return (
            (closedWeekdays?.has(day.day()) ?? false) ||
            (closedDates?.has(dateStr) ?? false) ||
            (takenDates?.has(dateStr) ?? false)
        );
    };
    const shouldDisableDateForRow = (index: number, day: Dayjs) =>
        isUnavailableDate(day) || rowsApi.rows.some((row, i) => i !== index && row.date?.isSame(day, 'day'));

    const today = dayjs().startOf('day');
    const planningRange = singleRow
        ? { minDate: today, maxDate: today.add(2, 'month').endOf('month') }
        : getPlanningDateRange(today);
    const isValidDateForRow = (index: number, day: Dayjs | null) =>
        !!day?.isValid() &&
        !day.isBefore(planningRange.minDate, 'day') &&
        !day.isAfter(planningRange.maxDate, 'day') &&
        !shouldDisableDateForRow(index, day);

    return {
        rowsApi,
        rowServerErrors,
        loadRowServerErrors,
        handleRemoveRow,
        handleDateChange,
        handleStatusChange,
        shouldDisableDateForRow,
        planningRange,
        isValidDateForRow,
    };
}

export type DateStatusRowsState<S extends string> = ReturnType<typeof useDateStatusRows<S>>;
