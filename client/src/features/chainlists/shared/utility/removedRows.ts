import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { RowFormField } from 'features/chainlists/shared/series/Task.types';
import { failureMessage } from 'services/apiClient';

type Listener = () => void;

export interface RemovedRow {
    blueprintId: string;
    serialNumber: number;
    formData: RowFormField[];
    settled: boolean;
}

const listeners = new Set<Listener>();
let removedRows: ReadonlyMap<string, RemovedRow> = new Map();

const publishRemovedRows = (next: ReadonlyMap<string, RemovedRow>) => {
    removedRows = next;
    listeners.forEach((listener) => listener());
};

export const isTemporaryRowId = (id: string): boolean => id.startsWith('temp_row_');

export function markRowRemoved(rowId: string, row: Omit<RemovedRow, 'settled'>): void {
    if (removedRows.has(rowId)) return;
    publishRemovedRows(new Map(removedRows).set(rowId, { ...row, settled: false }));
}

export function settleRemovedRow(rowId: string): void {
    const row = removedRows.get(rowId);
    if (!row) return;
    publishRemovedRows(new Map(removedRows).set(rowId, { ...row, settled: true }));
}

export function restoreRemovedRow(rowId: string): void {
    if (!removedRows.has(rowId)) return;
    const next = new Map(removedRows);
    next.delete(rowId);
    publishRemovedRows(next);
}

export function getRemovedRows(): ReadonlyMap<string, RemovedRow> {
    return removedRows;
}

export function subscribeRemovedRows(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

interface RowRemoval {
    rowId: string;
    row: Omit<RemovedRow, 'settled'>;
    remove: () => Promise<unknown>;
    enqueue: (options: EnqueueOptions) => () => void;
}

export const queueRowRemoval = ({ rowId, row, remove, enqueue }: RowRemoval): void => {
    if (removedRows.has(rowId)) return;
    markRowRemoved(rowId, row);
    enqueue({
        message: 'Entry will be deleted',
        undo: true,
        onCommit: () =>
            remove().then(
                () => settleRemovedRow(rowId),
                (error: unknown) => {
                    restoreRemovedRow(rowId);
                    enqueue({
                        message: failureMessage(error, 'Failed to remove row'),
                        immediate: true,
                    });
                },
            ),
        onUndo: () => restoreRemovedRow(rowId),
    });
};
