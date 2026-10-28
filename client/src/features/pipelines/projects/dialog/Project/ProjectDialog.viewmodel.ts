import { useState, useEffect, useRef } from 'react';
import { useContentDialogRows } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, DEFAULT_START_NUMBER, MAX_START_NUMBER } from './ProjectDialog.model';
import type { ProjectDialogProps, ProjectRowInput } from './ProjectDialog.types';

interface DirtySnapshot {
    blueprintId: string;
    rows: ProjectRowInput[];
}

const createRow = (): ProjectRowInput => ({ name: '', start_number: DEFAULT_START_NUMBER });

function extractRowErrors(flat: Record<string, string>): Record<number, Record<string, string>> {
    const rows: Record<number, Record<string, string>> = {};
    for (const [path, message] of Object.entries(flat)) {
        const [indexStr, ...rest] = path.split('.');
        if (!indexStr || !/^\d+$/.test(indexStr)) continue;
        (rows[Number(indexStr)] ??= {})[rest.join('.')] = message;
    }
    return rows;
}

export function useProjectDialogViewModel({
    isOpen,
    initialCreateData,
    serverFieldErrors,
    onSave,
}: Pick<ProjectDialogProps, 'isOpen' | 'initialCreateData' | 'serverFieldErrors' | 'onSave'>) {
    const [blueprintId, setBlueprintId] = useState('');
    const [startNumberErrors, setStartNumberErrors] = useState<boolean[]>([false]);
    const rowsApi = useContentDialogRows<ProjectRowInput>({
        createRow,
        initial: [createRow()],
        isRowValid: (row) => row.name.trim().length >= NAME_MIN_CHARS && row.name.trim().length <= NAME_MAX_CHARS,
        canAddOnEnter: true,
        onRowAdded: () => setStartNumberErrors((prev) => [...prev, false]),
        onRowRemoved: (index) => setStartNumberErrors((prev) => prev.filter((_, i) => i !== index)),
    });
    const [blueprintIdError, setBlueprintIdError] = useState(false);
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});
    const [blueprintIdServerError, setBlueprintIdServerError] = useState<string | undefined>(undefined);
    const initialRef = useRef<DirtySnapshot>({ blueprintId: '', rows: [createRow()] });

    useEffect(() => {
        if (!isOpen) return;
        setBlueprintIdError(false);
        const initialRows: ProjectRowInput[] = initialCreateData
            ? initialCreateData.rows.map((row) => ({ ...row }))
            : [createRow()];
        const initial = {
            blueprintId: initialCreateData?.blueprint_id ?? '',
            rows: initialRows,
        };
        initialRef.current = initial;
        setBlueprintId(initial.blueprintId);
        rowsApi.setRows(initialRows);
        rowsApi.setRowErrors(initialRows.map(() => false));
        setStartNumberErrors(initialRows.map(() => false));
        const flat = flattenFieldErrors(serverFieldErrors);
        setRowServerErrors(extractRowErrors(flat));
        setBlueprintIdServerError(flat.blueprint_id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, initialCreateData]);

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
            return next;
        });

    const handleInputChange = (index: number, value: string) => {
        if (value.length > NAME_MAX_CHARS) return;
        rowsApi.updateRow(index, { name: value });
        if (rowsApi.rowErrors[index]) rowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
    };

    const handleStartNumberChange = (index: number, value: number) => {
        rowsApi.updateRow(index, { start_number: value });
        if (startNumberErrors[index]) setStartNumberErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
    };

    const handleRemoveField = (index: number) => {
        rowsApi.removeRow(index);
    };

    const handleSave = () => {
        const trimmedRows = rowsApi.rows.map((r) => ({ name: r.name.trim(), start_number: r.start_number }));
        const newErrors = trimmedRows.map((r) => r.name.length < NAME_MIN_CHARS || r.name.length > NAME_MAX_CHARS);
        const newStartNumberErrors = trimmedRows.map(
            (r) => !Number.isInteger(r.start_number) || r.start_number < 1 || r.start_number > MAX_START_NUMBER,
        );
        const bErr = !blueprintId;

        if (newErrors.some(Boolean) || newStartNumberErrors.some(Boolean) || bErr) {
            rowsApi.setRowErrors(newErrors);
            setStartNumberErrors(newStartNumberErrors);
            setBlueprintIdError(bErr);
            return;
        }

        onSave({ blueprint_id: blueprintId, rows: trimmedRows });
    };

    return {
        blueprintId,
        setBlueprintId,
        rowsApi,
        startNumberErrors,
        blueprintIdError,
        setBlueprintIdError,
        rowServerErrors,
        blueprintIdServerError,
        setBlueprintIdServerError,
        initialRef,
        handleInputChange,
        handleStartNumberChange,
        handleRemoveField,
        handleSave,
    };
}
