import type { ReactNode, RefObject } from 'react';
import type { DialogProps } from '@mui/material';

export type ContentDialogType = 'create' | 'modify' | 'filter' | 'preview';

export interface ContentDialogProps {
    sx?: DialogProps['sx'];
    isOpen: boolean;
    title: string;
    children: ReactNode;
    onCancel: () => void;
    onExited?: () => void;
    onConfirm?: () => void;
    type?: ContentDialogType;
    confirmLabel?: string;
    cancelLabel?: string;
    confirmDisabled?: boolean;
    skipDirtyCheck?: boolean;
    cancelDisabled?: boolean;
    fullHeight?: boolean;
    maxWidth?: DialogProps['maxWidth'];
    contentRef?: RefObject<HTMLDivElement | null>;
}

export interface ContentDialogContextValue {
    reportFieldValidity: (id: string, valid: boolean) => void;
    clearFieldValidity: (id: string) => void;
    reportDirty: (dirty: boolean) => void;
    isPreview: boolean;
    type: ContentDialogType;
}

export interface DialogRowsResult<T> {
    rows: T[];
    setRows: (rows: T[] | ((prev: T[]) => T[])) => void;
    addRow: () => void;
    removeRow: (index: number) => void;
    updateRow: (index: number, patch: Partial<T>) => void;
    setRowAt: (index: number, value: T) => void;
    canAddRow: boolean;
    maxRows: number;
}
