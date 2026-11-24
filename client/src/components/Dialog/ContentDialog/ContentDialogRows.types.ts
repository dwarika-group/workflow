import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';

export interface UseContentDialogRowsOptions<T> {
    createRow: () => T;
    initial?: T[];
    isRowValid: (row: T) => boolean;
    canAddOnEnter?: boolean;
    minRows?: number;
    onRowAdded?: () => void;
    onRowRemoved?: (index: number) => void;
}

export interface UseContentDialogRowsResult<T> {
    rows: T[];
    setRows: (rows: T[] | ((prev: T[]) => T[])) => void;
    updateRow: (index: number, patch: Partial<T>) => void;
    setRowAt: (index: number, value: T) => void;
    addRow: () => void;
    removeRow: (index: number) => void;
    canAddRow: boolean;
    rowErrors: boolean[];
    setRowErrors: (updater: boolean[] | ((prev: boolean[]) => boolean[])) => void;
    handleRowKeyDown: (e: KeyboardEvent<HTMLDivElement>, index: number) => void;
    scrollRef: RefObject<HTMLDivElement | null>;
    innerRef: RefObject<HTMLDivElement | null>;
    inputRefs: RefObject<(HTMLInputElement | null)[]>;
}

export interface ContentDialogRowListProps<T> {
    rows: T[];
    renderRow: (row: T, index: number, isPreview: boolean) => ReactNode;
    getRowKey?: (row: T, index: number) => string | number;
    scrollRef?: RefObject<HTMLDivElement | null>;
    innerRef?: RefObject<HTMLDivElement | null>;
    boxed?: boolean;
    maxHeight?: number;
    snapRows?: boolean;
    sx?: SxProps<Theme>;
    loading?: boolean;
    loadingText?: string;
    emptyText?: string;
}
