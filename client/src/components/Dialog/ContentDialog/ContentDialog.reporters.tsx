import type { RefObject } from 'react';
import { useContentDialogField, useContentDialogDirty } from './ContentDialog.viewmodel';

export function FieldValidity({ valid, id }: { valid: boolean; id?: string }) {
    useContentDialogField(valid, id);
    return null;
}

export function DirtyReporter<T>({
    current,
    initialRef,
    select,
}: {
    current: T;
    initialRef: RefObject<T>;
    select?: (value: T) => unknown;
}) {
    useContentDialogDirty(current, initialRef, select);
    return null;
}

export function ContentDialogState<T>({
    valid,
    current,
    initialRef,
    select,
    id,
}: {
    valid: boolean;
    current: T;
    initialRef: RefObject<T>;
    select?: (value: T) => unknown;
    id?: string;
}) {
    useContentDialogField(valid, id);
    useContentDialogDirty(current, initialRef, select);
    return null;
}
