import { useCallback, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useDialogRows, useFocusOnAddRow } from './ContentDialog.viewmodel';
import type { UseContentDialogRowsOptions, UseContentDialogRowsResult } from './ContentDialogRows.types';

export function useContentDialogRows<T>({
    createRow,
    initial,
    isRowValid,
    canAddOnEnter = true,
    minRows = 1,
    onRowAdded,
    onRowRemoved,
}: UseContentDialogRowsOptions<T>): UseContentDialogRowsResult<T> {
    const rowsApi = useDialogRows<T>(createRow, initial, minRows);
    const { requestFocusOnAdd, scrollRef, innerRef, inputRefs } = useFocusOnAddRow(rowsApi.rows.length);
    const [rowErrors, setRowErrors] = useState<boolean[]>(() => (initial ?? [createRow()]).map(() => false));

    const addRow = useCallback(() => {
        if (!canAddOnEnter || !rowsApi.canAddRow) return;
        requestFocusOnAdd();
        rowsApi.addRow();
        setRowErrors((prev) => [...prev, false]);
        onRowAdded?.();
    }, [canAddOnEnter, rowsApi, requestFocusOnAdd, onRowAdded]);

    const removeRow = useCallback(
        (index: number) => {
            if (rowsApi.rows.length <= minRows) return;
            rowsApi.removeRow(index);
            setRowErrors((prev) => prev.filter((_, i) => i !== index));
            onRowRemoved?.(index);
        },
        [rowsApi, minRows, onRowRemoved],
    );

    const handleRowKeyDown = useCallback(
        (e: KeyboardEvent<HTMLDivElement>, index: number) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (!isRowValid(rowsApi.rows[index])) {
                setRowErrors((prev) => prev.map((err, i) => (i === index ? true : err)));
                return;
            }
            if (index < rowsApi.rows.length - 1) {
                inputRefs.current[index + 1]?.focus();
                return;
            }
            addRow();
        },
        [isRowValid, rowsApi.rows, inputRefs, addRow],
    );

    return {
        rows: rowsApi.rows,
        setRows: rowsApi.setRows,
        updateRow: rowsApi.updateRow,
        setRowAt: rowsApi.setRowAt,
        addRow,
        removeRow,
        canAddRow: canAddOnEnter && rowsApi.canAddRow,
        rowErrors,
        setRowErrors,
        handleRowKeyDown,
        scrollRef,
        innerRef,
        inputRefs,
    };
}
