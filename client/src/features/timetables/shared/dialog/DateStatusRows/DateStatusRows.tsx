import type { KeyboardEvent } from 'react';
import { Stack, Typography } from '@mui/material';
import type { Dayjs } from 'dayjs';
import { OptionPicker, DatePicker, ContentDialogRowList, useContentDialogField } from 'components';
import { fieldErrorProps } from 'utils/fieldErrors';
import { APP_SPACING } from 'config/theme';
import { MAX_TIMETABLE_DATES } from './DateStatusRows.model';
import type { DateStatusRow, DateStatusRowsState } from './useDateStatusRows';

interface StatusOption<S extends string> {
    value: S;
    label: string;
}

interface DateStatusRowItemProps<S extends string> {
    index: number;
    row: DateStatusRow<S>;
    canRemove: boolean;
    isDraft: boolean;
    closeOnSelect?: boolean;
    shouldDisableRangeEnd: (first: Dayjs, last: Dayjs) => boolean;
    onRangeChange?: (first: Dayjs, last: Dayjs) => void;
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
    minDate: Dayjs;
    maxDate: Dayjs;
    valid: boolean;
}

function DateStatusRowItem<S extends string>({
    index,
    row,
    canRemove,
    isDraft,
    closeOnSelect,
    onRangeChange,
    shouldDisableRangeEnd,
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
    minDate,
    maxDate,
    valid,
}: DateStatusRowItemProps<S>) {
    useContentDialogField(isDraft || valid);
    const datePickerProps = {
        label: `Date ${index + 1}`,
        minDate,
        maxDate,
        shouldDisableDate,
        slotProps: {
            textField: {
                required: !isDraft,
                ...fieldErrorProps(
                    serverErrors,
                    'date',
                    error || (!!row.date && !valid),
                    'Please select an available date.',
                ),
                inputRef: (el: HTMLInputElement | null) => setInputRef(index, el),
                onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => onKeyDown(e, index),
            },
        },
    };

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
            {onRangeChange ? (
                <DatePicker
                    key="range"
                    {...datePickerProps}
                    shouldDisableRangeEnd={shouldDisableRangeEnd}
                    onRangeChange={onRangeChange}
                />
            ) : (
                <DatePicker
                    key="single"
                    {...datePickerProps}
                    value={row.date}
                    closeOnSelect={closeOnSelect}
                    disablePast={disablePast}
                    onChange={(value, context) => {
                        if (context.source === 'field' && !context.validationError) onDateChange(index, value);
                    }}
                    onAccept={(value, context) => {
                        if (!context.validationError) onDateChange(index, value);
                    }}
                    {...(!isDraft && {
                        onDelete: () => onRemove(index),
                        deleteLabel: 'Remove',
                        deleteDisabled: !canRemove,
                    })}
                />
            )}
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
    const {
        rowsApi,
        remainingDates,
        entries,
        singleDateSelection,
        allowsRange,
        canSelectStatus,
        shouldDisableRangeEnd,
        rowServerErrors,
        handleDateChange,
        handleRangeChange,
        handleStatusChange,
        handleRemoveRow,
        shouldDisableDateForRow,
        planningRange,
        isValidDateForRow,
    } = dateRows;

    return (
        <>
            <ContentDialogRowList
                rows={!singleRow && remainingDates <= 0 ? entries : rowsApi.rows}
                scrollRef={rowsApi.scrollRef}
                innerRef={rowsApi.innerRef}
                renderRow={(row, index) => (
                    <DateStatusRowItem
                        index={index}
                        row={row}
                        statusOptions={statusOptions.filter(
                            ({ value }) => value === row.status || canSelectStatus(index, value),
                        )}
                        canRemove={!singleRow}
                        isDraft={!singleRow && index === rowsApi.rows.length - 1}
                        closeOnSelect={singleDateSelection}
                        shouldDisableRangeEnd={shouldDisableRangeEnd}
                        onRangeChange={
                            allowsRange(index) ? (first, last) => handleRangeChange(index, first, last) : undefined
                        }
                        error={rowsApi.rowErrors[index]}
                        serverErrors={rowServerErrors[index]}
                        onDateChange={handleDateChange}
                        onStatusChange={handleStatusChange}
                        onRemove={handleRemoveRow}
                        onKeyDown={rowsApi.handleRowKeyDown}
                        setInputRef={(i, el) => {
                            rowsApi.inputRefs.current[i] = el;
                        }}
                        {...planningRange}
                        valid={isValidDateForRow(index, row.date)}
                        shouldDisableDate={(day) => shouldDisableDateForRow(index, day)}
                        disablePast={singleRow}
                    />
                )}
            />
            {!singleRow && remainingDates <= 0 && (
                <Typography variant="caption" color="text.secondary">
                    Maximum of {MAX_TIMETABLE_DATES} dates selected.
                </Typography>
            )}
        </>
    );
}
