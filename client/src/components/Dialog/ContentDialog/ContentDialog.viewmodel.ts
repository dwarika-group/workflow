import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useId,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import type { RefObject } from 'react';
import { useDialogStackVisibility } from 'components/Dialog/stack';
import { useToastContext } from 'providers/ToastProvider';
import { CHANGED_ELSEWHERE_MESSAGE, MAX_DIALOG_ROWS, createSourceTracker } from './ContentDialog.model';
import type { ContentDialogContextValue, ContentDialogProps, DialogRowsResult } from './ContentDialog.types';

export const ContentDialogContext = createContext<ContentDialogContextValue | null>(null);

export function useContentDialogViewModel({
    isOpen,
    onConfirm,
    cancelLabel,
    confirmDisabled,
    type = 'create',
    skipDirtyCheck,
}: Pick<ContentDialogProps, 'isOpen' | 'onConfirm' | 'cancelLabel' | 'confirmDisabled' | 'type' | 'skipDirtyCheck'>) {
    const [validity, setValidity] = useState<Record<string, boolean>>({});
    const [dirty, setDirty] = useState(false);
    const isPreview = type === 'preview';

    const suppressed = useDialogStackVisibility(isOpen);

    const reportFieldValidity = useCallback((id: string, valid: boolean) => {
        setValidity((prev) => (prev[id] === valid ? prev : { ...prev, [id]: valid }));
    }, []);

    const clearFieldValidity = useCallback((id: string) => {
        setValidity((prev) => {
            if (!(id in prev)) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
        });
    }, []);

    const reportDirty = useCallback((value: boolean) => {
        setDirty((prev) => (prev === value ? prev : value));
    }, []);

    const ctxValue = useMemo(
        () => ({ reportFieldValidity, clearFieldValidity, reportDirty, isPreview, type }),
        [reportFieldValidity, clearFieldValidity, reportDirty, isPreview, type],
    );

    const fieldIds = Object.keys(validity);
    const allFieldsValid = fieldIds.length > 0 && fieldIds.every((id) => validity[id]);
    const needsDirty = (type === 'modify' || type === 'filter') && !skipDirtyCheck;
    const computedDisabled = !allFieldsValid || (needsDirty && !dirty) || !!confirmDisabled;
    const resolvedOnConfirm = isPreview ? undefined : onConfirm;
    const resolvedCancelLabel = cancelLabel ?? (resolvedOnConfirm ? 'Cancel' : 'Close');

    return {
        ctxValue,
        computedDisabled,
        resolvedCancelLabel,
        resolvedOnConfirm,
        isPreview,
        suppressed,
    };
}

export function useContentDialogPreview(): boolean {
    const ctx = useContext(ContentDialogContext);
    return ctx?.isPreview ?? false;
}

export function useContentDialogType(): ContentDialogProps['type'] {
    const ctx = useContext(ContentDialogContext);
    return ctx?.type ?? 'create';
}

export function useContentDialogField(valid: boolean, id?: string): boolean {
    const autoId = useId();
    const fieldId = id ?? autoId;
    const ctx = useContext(ContentDialogContext);

    useLayoutEffect(() => {
        ctx?.reportFieldValidity(fieldId, valid);
    }, [ctx, fieldId, valid]);

    useEffect(() => () => ctx?.clearFieldValidity(fieldId), [ctx, fieldId]);

    return valid;
}

export function useContentDialogDirty<T>(
    current: T,
    initialRef: RefObject<T>,
    select?: (value: T) => unknown,
): boolean {
    const ctx = useContext(ContentDialogContext);
    const currentValue = select ? select(current) : current;
    // eslint-disable-next-line react-hooks/refs
    const initialValue = select ? select(initialRef.current) : initialRef.current;
    const isDirty = JSON.stringify(currentValue) !== JSON.stringify(initialValue);

    useLayoutEffect(() => {
        ctx?.reportDirty(isDirty);
    }, [ctx, isDirty]);

    return isDirty;
}

export function useDialogRows<T>(createRow: () => T, initial?: T[], minRows = 1): DialogRowsResult<T> {
    const [rows, setRows] = useState<T[]>(() => initial ?? [createRow()]);

    const addRow = useCallback(() => {
        setRows((prev) => (prev.length >= MAX_DIALOG_ROWS ? prev : [...prev, createRow()]));
    }, [createRow]);

    const removeRow = useCallback(
        (index: number) => {
            setRows((prev) => (prev.length <= minRows ? prev : prev.filter((_, i) => i !== index)));
        },
        [minRows],
    );

    const updateRow = useCallback((index: number, patch: Partial<T>) => {
        setRows((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    }, []);

    const setRowAt = useCallback((index: number, value: T) => {
        setRows((prev) => prev.map((row, i) => (i === index ? value : row)));
    }, []);

    return {
        rows,
        setRows,
        addRow,
        removeRow,
        updateRow,
        setRowAt,
        canAddRow: rows.length < MAX_DIALOG_ROWS,
        maxRows: MAX_DIALOG_ROWS,
    };
}

export function useFocusOnAddRow(rowCount: number) {
    const focusOnAdd = useRef(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const innerRef = useRef<HTMLDivElement>(null);
    const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

    useEffect(() => {
        if (!focusOnAdd.current) return;
        focusOnAdd.current = false;
        const lastIdx = rowCount - 1;
        const outer = scrollRef.current;
        const inner = innerRef.current;
        if (!outer || !inner) return;
        let timer: ReturnType<typeof setTimeout>;
        const ro = new ResizeObserver(() => {
            outer.scrollTop = outer.scrollHeight;
            clearTimeout(timer);
            timer = setTimeout(() => {
                inputRefs.current[lastIdx]?.focus();
                ro.disconnect();
            }, 100);
        });
        ro.observe(inner);
        return () => {
            ro.disconnect();
            clearTimeout(timer);
        };
    }, [rowCount]);

    const requestFocusOnAdd = useCallback(() => {
        focusOnAdd.current = true;
    }, []);

    return { requestFocusOnAdd, scrollRef, innerRef, inputRefs };
}

export function useChangedElsewhereNotice(): () => void {
    const { enqueue } = useToastContext();
    return useCallback(() => enqueue({ message: CHANGED_ELSEWHERE_MESSAGE }), [enqueue]);
}

export function useDialogSourceSync<S>({
    isOpen,
    source,
    isDirty,
    onChange,
}: {
    isOpen: boolean;
    source: S;
    isDirty: () => boolean;
    onChange?: (incoming: S, previous: S, dirty: boolean) => void;
}): number {
    const notifyChangedElsewhere = useChangedElsewhereNotice();
    const [tracker] = useState(() => createSourceTracker(source));
    const [version, setVersion] = useState(0);
    const latestRef = useRef({ isDirty, onChange });
    const wasOpenRef = useRef(isOpen);

    useEffect(() => {
        latestRef.current = { isDirty, onChange };
    });

    useEffect(() => {
        const opening = isOpen && !wasOpenRef.current;
        wasOpenRef.current = isOpen;
        if (opening) {
            tracker.reset(source);
            return;
        }
        const change = tracker.observe(source, isOpen, () => latestRef.current.isDirty());
        if (change.kind === 'none') return;
        const conflict = change.kind === 'conflict';
        const handler = latestRef.current.onChange;
        if (handler) handler(source, change.previous, conflict);
        // eslint-disable-next-line react-hooks/set-state-in-effect
        else if (!conflict) setVersion((v) => v + 1);
        if (conflict) notifyChangedElsewhere();
    }, [isOpen, source, tracker, notifyChangedElsewhere]);

    return version;
}
