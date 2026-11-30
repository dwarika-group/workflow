import type { KeyboardEvent } from 'react';
import { Stack } from '@mui/material';
import { getPlanningDateRange } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { OptionPicker, DatePicker, ContentDialogRowList, useContentDialogField } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { APP_SPACING } from 'config/theme';
import type { DateStatusRow, DateStatusRowsState } from './useDateStatusRows';

interface StatusOption<S extends string> {
    value: S;
    label: string;
}

interface DateStatusRowItemProps<S extends string> {
    index: number;
    row: DateStatusRow<S>;
    canRemove: boolean;
    disablePast?: boolean;
    statusOptions: StatusOption<S>[];
    error: boolean;
    serverErrors?: Record<string, string>;
    onDateChange: (index: number, value: Dayjs | null) => void;
    onStatusChange: (index: number, value: S) => void;
    onRemove: (index: number) => void;
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    setInputRef: (index: number, el: HTMLInputElement | null) => void;
    shouldDisableDate: (day: Dayjs) => boolean;
}

function DateStatusRowItem<S extends string>({
    index,
    row,
    canRemove,
    disablePast,
    statusOptions,
    error,
    serverErrors,
    onDateChange,
    onStatusChange,
    onRemove,
    onKeyDown,
    setInputRef,
    shouldDisableDate,
}: DateStatusRowItemProps<S>) {
    useContentDialogField(row.date !== null);

    return (
        <Stack direction="row" spacing={APP_SPACING} sx={{ alignItems: 'flex-start' }}>
            <OptionPicker<S>
                sx={{ width: 112, flexShrink: 0 }}
                options={statusOptions}
                value={row.status}
                onChange={(v) => onStatusChange(index, v)}
                label={`Status ${index + 1}`}
                required
                {...fieldErrorProps(serverErrors, 'status', false, '')}
            />
            <DatePicker
                label={`Date ${index + 1}`}
                value={row.date}
                disablePast={disablePast}
                {...getPlanningDateRange()}
                onChange={(v) => onDateChange(index, v)}
                shouldDisableDate={shouldDisableDate}
                onDelete={() => onRemove(index)}
                deleteLabel="Remove"
                deleteDisabled={!canRemove}
                slotProps={{
                    textField: {
                        ...fieldErrorProps(serverErrors, 'date', error, 'Please select a date.'),
                        inputRef: (el) => setInputRef(index, el),
                        onKeyDown: (e) => onKeyDown(e as KeyboardEvent<HTMLDivElement>, index),
                    },
                }}
            />
        </Stack>
    );
}

export function DateStatusRows<S extends string>({
    dateRows,
    statusOptions,
    singleRow,
}: {
    dateRows: DateStatusRowsState<S>;
    statusOptions: StatusOption<S>[];
    singleRow?: boolean;
}) {
    const { rowsApi, rowServerErrors, handleDateChange, handleStatusChange, handleRemoveRow, shouldDisableDateForRow } =
        dateRows;

    return (
        <ContentDialogRowList
            rows={rowsApi.rows}
            scrollRef={rowsApi.scrollRef}
            innerRef={rowsApi.innerRef}
            renderRow={(row, index) => (
                <DateStatusRowItem
                    index={index}
                    row={row}
                    statusOptions={statusOptions}
                    canRemove={!singleRow && rowsApi.rows.length > 1}
                    error={rowsApi.rowErrors[index]}
                    serverErrors={rowServerErrors[index]}
                    onDateChange={handleDateChange}
                    onStatusChange={handleStatusChange}
                    onRemove={handleRemoveRow}
                    onKeyDown={rowsApi.handleRowKeyDown}
                    setInputRef={(i, el) => {
                        rowsApi.inputRefs.current[i] = el;
                    }}
                    shouldDisableDate={(day) => shouldDisableDateForRow(index, day)}
                    disablePast={singleRow}
                />
            )}
        />
    );
}
