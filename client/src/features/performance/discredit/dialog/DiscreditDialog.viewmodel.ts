import { useEffect, useRef, useState } from 'react';
import { useContentDialogRows, useDialogSourceSync } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MIN_NOTE_CHARS } from './DiscreditDialog.model';
import type { DiscreditInput } from './DiscreditDialog.types';

function extractRowErrors(flat: Record<string, string>, isModify: boolean): Record<number, Record<string, string>> {
    if (isModify) {
        return Object.keys(flat).length > 0 ? { 0: flat } : {};
    }
    const rows: Record<number, Record<string, string>> = {};
    for (const [path, message] of Object.entries(flat)) {
        const [indexStr, ...rest] = path.split('.');
        if (!indexStr || !/^\d+$/.test(indexStr)) continue;
        (rows[Number(indexStr)] ??= {})[rest.join('.')] = message;
    }
    return rows;
}

export function useDiscreditDialogViewModel(
    isOpen: boolean,
    initialInputs: DiscreditInput[] | undefined,
    isModify: boolean,
    serverFieldErrors?: Record<string, string[]>,
) {
    const rowsApi = useContentDialogRows<DiscreditInput>({
        createRow: () => ({ text: '', points: -5 }),
        isRowValid: (input) => input.text.trim().length >= MIN_NOTE_CHARS,
        canAddOnEnter: !isModify,
    });
    const initialInputsRef = useRef<DiscreditInput[]>([{ text: '', points: -5 }]);
    const syncVersion = useDialogSourceSync({
        isOpen: isOpen && isModify,
        source: initialInputs ?? null,
        isDirty: () => JSON.stringify(rowsApi.rows) !== JSON.stringify(initialInputsRef.current),
    });
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});

    useEffect(() => {
        if (!isOpen) return;
        const initial = initialInputs && initialInputs.length > 0 ? [...initialInputs] : [{ text: '', points: -5 }];
        initialInputsRef.current = initial;
        rowsApi.setRows(initial.map((inp) => ({ ...inp })));
        rowsApi.setRowErrors(initial.map(() => false));
        setRowServerErrors(extractRowErrors(flattenFieldErrors(serverFieldErrors), isModify));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
            return next;
        });

    const handleTextChange = (index: number, value: string) => {
        if (value.length > 100) return;
        rowsApi.updateRow(index, { text: value });
        if (rowsApi.rowErrors[index]) rowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
    };

    const handlePointsChange = (index: number, value: number) => {
        rowsApi.updateRow(index, { points: value });
        clearRowServerError(index);
    };

    const handleRemoveField = (index: number) => {
        rowsApi.removeRow(index);
    };

    const makeHandleSave = (onSave: (items: DiscreditInput[]) => void) => () => {
        const newErrors = rowsApi.rows.map((v) => v.text.trim().length < MIN_NOTE_CHARS);
        if (newErrors.some(Boolean)) {
            rowsApi.setRowErrors(newErrors);
            return;
        }
        onSave(rowsApi.rows);
    };

    return {
        rowsApi,
        initialInputsRef,
        rowServerErrors,
        handleTextChange,
        handlePointsChange,
        handleRemoveField,
        makeHandleSave,
    };
}
