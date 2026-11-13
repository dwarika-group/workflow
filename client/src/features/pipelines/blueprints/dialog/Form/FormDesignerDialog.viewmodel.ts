import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import SettingsIcon from '@mui/icons-material/SettingsTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { useDialogSourceSync, useRowMenu } from 'components';
import type { OptionMenuItem } from 'components';
import { groupIndicesByRow } from 'components/FormEngine';
import { useToastContext } from 'providers/ToastProvider';
import { stableStringify } from 'utils/stableStringify';
import { MIN_MODIFY_DELAY_MS } from 'features/pipelines/shared/Pipelines.model';
import {
    MAX_FORM_FIELDS,
    isDraggableField,
    nextRow,
    uniqueFieldLabel,
    moveFieldToSlot,
    swapFieldInSlot,
    detachField,
    moveGroupBeforeIndex,
    swapGroupWithGroup,
    countedFieldCount,
    validateForm,
    DEFAULT_FORM_TEMPLATE,
    buildFormExport,
    downloadFormExport,
    parseFormImportFile,
    applyImportedForm,
} from './FormDesignerDialog.model';
import type { FormDesignerDialogProps, AppendableFieldType } from './FormDesignerDialog.types';
import type { FormFieldConfig } from 'features/pipelines/blueprints/series/BlueprintItem.types';
import { failureMessage } from 'services/apiClient';

const APPEND_LABEL: Record<AppendableFieldType, string> = {
    text: 'Text Input',
    number: 'Number Input',
    options: 'Option Input',
    photos: 'Upload Photos',
    documents: 'Upload Docs',
};
const DEFAULT_OPTIONS = ['Apple', 'Banana', 'Cherry'];
const FIELD_DEFAULTS: Record<AppendableFieldType, Partial<FormFieldConfig>> = {
    text: { hint: 'eg. John Doe', min: 1, max: 25 },
    number: { hint: 'eg. 3', min: 1, max: 100, minLength: 1, maxLength: 25 },
    options: { options: DEFAULT_OPTIONS },
    photos: { min: 1, max: 6 },
    documents: { min: 1, max: 6 },
};

export function useFormDesignerDialogViewModel({
    isOpen,
    initialForm,
    requiresDuration,
    requiresSerial,
    reservedLabels = [],
    onSave,
}: Pick<
    FormDesignerDialogProps,
    'isOpen' | 'initialForm' | 'requiresDuration' | 'requiresSerial' | 'reservedLabels' | 'onSave'
>) {
    const { enqueue } = useToastContext();
    const [mode, setMode] = useState<'edit' | 'preview'>('edit');
    const [fields, setFields] = useState<FormFieldConfig[]>([]);
    const [error, setError] = useState('');
    const importFileInputRef = useRef<HTMLInputElement>(null);
    const [exporting, setExporting] = useState(false);
    const [importing, setImporting] = useState(false);
    const transferTimerRef = useRef<number | undefined>(undefined);
    const [draggingIndex, setDraggingIndex] = useState<number | null>(null);
    const [dragKind, setDragKind] = useState<'slot' | 'row' | null>(null);
    const [dragOverRow, setDragOverRow] = useState<number | null>(null);
    const [dragOverIndices, setDragOverIndices] = useState<number[]>([]);
    const [reorderMode, setReorderMode] = useState(false);
    const [settingsIndex, setSettingsIndex] = useState<number | null>(null);
    const { menu, setMenu, openMenu, setAnchor } = useRowMenu();
    const initialRef = useRef<FormFieldConfig[]>([]);

    const syncVersion = useDialogSourceSync({
        isOpen,
        source: initialForm,
        isDirty: () => stableStringify(fields) !== stableStringify(initialRef.current),
    });

    useEffect(() => {
        if (isOpen) return;
        window.clearTimeout(transferTimerRef.current);
        setExporting(false);
        setImporting(false);
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        setMode('preview');
        setReorderMode(false);
        setError('');
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const form = initialForm.length > 0 ? initialForm : DEFAULT_FORM_TEMPLATE;
        setFields(form);
        initialRef.current = form;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const hasPhotos = fields.some((f) => f.type === 'photos');
    const hasDocuments = fields.some((f) => f.type === 'documents');

    const handleAppendField = (type: AppendableFieldType) => {
        if (type === 'photos' && hasPhotos) return;
        if (type === 'documents' && hasDocuments) return;
        if (
            (type === 'text' || type === 'number' || type === 'options') &&
            countedFieldCount(fields) >= MAX_FORM_FIELDS
        ) {
            return;
        }

        setFields((prev) => {
            if (type === 'photos' || type === 'documents') {
                return [...prev, { label: APPEND_LABEL[type], type, required: false, ...FIELD_DEFAULTS[type] }];
            }
            const label = uniqueFieldLabel(APPEND_LABEL[type], prev);
            return [...prev, { label, type, required: false, row: nextRow(prev), ...FIELD_DEFAULTS[type] }];
        });
        setError('');
    };

    const handleFieldDragStart = (index: number) => {
        if (!isDraggableField(fields[index]!)) return;
        setDraggingIndex(index);
        setDragKind('slot');
    };

    const handleFieldDragOverRow = (row: number) => {
        if (draggingIndex !== null) setDragOverRow(row);
    };

    const handleFieldDragLeaveRow = (row: number) => {
        setDragOverRow((prev) => (prev === row ? null : prev));
        setDragOverIndices([]);
    };

    const handleFieldDragOverSlot = (index: number) => {
        if (draggingIndex !== null && draggingIndex !== index) setDragOverIndices([index]);
    };

    const handleFieldDragOverEmpty = () => {
        setDragOverIndices((prev) => (prev.length === 0 ? prev : []));
    };

    const handleFieldDragOverGroup = (indices: number[]) => {
        if (draggingIndex !== null) setDragOverIndices(indices);
    };

    const handleFieldDrop = (targetRow: number, targetSlot: number, targetIndex: number | null) => {
        if (draggingIndex === null) return;
        setFields((prev) =>
            targetIndex !== null && !reorderMode
                ? swapFieldInSlot(prev, draggingIndex, targetIndex)
                : moveFieldToSlot(prev, draggingIndex, targetRow, targetSlot),
        );
        setDraggingIndex(null);
        setDragKind(null);
        setDragOverRow(null);
        setDragOverIndices([]);
    };

    const handleFieldDragEnd = () => {
        setDraggingIndex(null);
        setDragKind(null);
        setDragOverRow(null);
        setDragOverIndices([]);
    };

    useEffect(() => {
        if (draggingIndex === null) return;
        const reset = () => {
            setDraggingIndex(null);
            setDragKind(null);
            setDragOverRow(null);
            setDragOverIndices([]);
        };
        window.addEventListener('dragend', reset);
        window.addEventListener('drop', reset);
        window.addEventListener('mouseup', reset);
        window.addEventListener('pointerup', reset);
        document.addEventListener('dragend', reset, true);
        return () => {
            window.removeEventListener('dragend', reset);
            window.removeEventListener('drop', reset);
            window.removeEventListener('mouseup', reset);
            window.removeEventListener('pointerup', reset);
            document.removeEventListener('dragend', reset, true);
        };
    }, [draggingIndex]);

    const handleDetachDrop = () => {
        if (draggingIndex === null) return;
        setFields((prev) => detachField(prev, draggingIndex));
        setDraggingIndex(null);
        setDragKind(null);
        setDragOverRow(null);
        setDragOverIndices([]);
    };

    const handleRowDragStart = (index: number) => {
        setDraggingIndex(index);
        setDragKind('row');
    };

    const handleRowDrop = (targetIndices: number[]) => {
        if (draggingIndex === null || targetIndices.length === 0) return;
        setFields((prev) => {
            const draggedGroup = groupIndicesByRow(prev).find((g) => g.includes(draggingIndex)) ?? [draggingIndex];
            return reorderMode
                ? moveGroupBeforeIndex(prev, draggedGroup, targetIndices[0]!)
                : swapGroupWithGroup(prev, draggedGroup, targetIndices);
        });
        setDraggingIndex(null);
        setDragKind(null);
        setDragOverRow(null);
        setDragOverIndices([]);
    };

    const handleOpenSettings = (index: number) => {
        setSettingsIndex(index);
    };
    const handleCloseSettings = () => setSettingsIndex(null);

    const handleSaveSettings = (patch: Partial<FormFieldConfig>) => {
        if (settingsIndex === null) return;
        setFields((prev) => prev.map((f, i) => (i === settingsIndex ? ({ ...f, ...patch } as FormFieldConfig) : f)));
        setSettingsIndex(null);
        setError('');
    };

    const isFixedField = (field: FormFieldConfig) => field.type === 'duration' || field.type === 'serial';

    const handleRemoveField = (index: number) => {
        setFields((prev) => {
            const target = prev[index];
            if (!target || isFixedField(target)) return prev;
            const removableCount = prev.filter((f) => !isFixedField(f)).length;
            if (removableCount <= 1) return prev;
            return prev.filter((_, i) => i !== index);
        });
        setError('');
    };

    const menuItems = useMemo((): OptionMenuItem[] => {
        if (!menu) return [];
        const field = fields[Number(menu.id)];
        if (!field) return [];
        const removableCount = fields.filter((f) => !isFixedField(f)).length;
        const isLastInput = !isFixedField(field) && removableCount <= 1;
        return [
            { id: 'settings', label: 'Settings', icon: SettingsIcon },
            ...(!isFixedField(field)
                ? [{ id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const, disabled: isLastInput }]
                : []),
        ];
    }, [menu, fields]);

    const handleMenuOpen = (index: number, anchor: HTMLElement) => openMenu(String(index), anchor);

    const handleMenuClick = (itemId: string) => {
        if (!menu) return;
        const index = Number(menu.id);
        setMenu(null);
        if (itemId === 'settings') handleOpenSettings(index);
        if (itemId === 'remove') handleRemoveField(index);
    };

    const handleSave = () => {
        const result = validateForm(fields, requiresDuration, requiresSerial, reservedLabels);
        if (result.error) {
            setError(result.error);
            return;
        }
        onSave(fields);
    };

    const handleExportForm = () => {
        setExporting(true);
        transferTimerRef.current = window.setTimeout(() => {
            setExporting(false);
            downloadFormExport(buildFormExport(fields));
        }, MIN_MODIFY_DELAY_MS);
    };

    const handleImportClick = () => {
        if (mode !== 'edit' || importing) return;
        importFileInputRef.current?.click();
    };

    const importFormFile = async (file: File) => {
        try {
            const parsed = await parseFormImportFile(file);
            const merged = applyImportedForm(parsed.fields, fields, requiresDuration, requiresSerial);
            const result = validateForm(merged, requiresDuration, requiresSerial, reservedLabels);
            if (result.error) {
                enqueue({ message: 'Imported form is invalid.', immediate: true });
                return;
            }
            setFields(merged);
            setError('');
        } catch (error) {
            enqueue({ message: failureMessage(error, 'Failed to import form'), immediate: true });
        } finally {
            setImporting(false);
        }
    };

    const handleImportFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;

        setImporting(true);
        transferTimerRef.current = window.setTimeout(() => {
            void importFormFile(file);
        }, MIN_MODIFY_DELAY_MS);
    };

    const existingLabels = useMemo(
        () => [...fields.filter((_, i) => i !== settingsIndex).map((f) => f.label), ...reservedLabels],
        [fields, settingsIndex, reservedLabels],
    );

    return {
        mode,
        setMode,
        fields,
        error,
        hasPhotos,
        hasDocuments,
        draggingIndex,
        dragKind,
        dragOverRow,
        dragOverIndices,
        reorderMode,
        setReorderMode,
        settingsIndex,
        settingsField: settingsIndex !== null ? (fields[settingsIndex] ?? null) : null,
        existingLabels,
        initialRef,
        handleAppendField,
        handleFieldDragStart,
        handleFieldDragOverRow,
        handleFieldDragLeaveRow,
        handleFieldDragOverSlot,
        handleFieldDragOverGroup,
        handleFieldDragOverEmpty,
        handleFieldDrop,
        handleFieldDragEnd,
        handleDetachDrop,
        handleRowDragStart,
        handleRowDrop,
        handleCloseSettings,
        handleSaveSettings,
        menu,
        menuItems,
        setAnchor,
        handleMenuOpen,
        handleMenuClick,
        handleSave,
        importFileInputRef,
        exporting,
        importing,
        handleExportForm,
        handleImportClick,
        handleImportFileChange,
    };
}
