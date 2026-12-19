import { useCallback, useEffect, useRef, useState } from 'react';

export interface UsePlainTextEditorOptions {
    value: string;
    onSave: (value: string, expected: string) => void;
    debounceMs?: number;
    maxLength?: number;
}

export function usePlainTextEditor({ value, onSave, debounceMs = 200, maxLength }: UsePlainTextEditorOptions) {
    const clamp = useCallback((v: string) => (maxLength !== undefined ? v.slice(0, maxLength) : v), [maxLength]);
    const [content, setContentState] = useState(() => clamp(value));
    const setContent = useCallback((v: string) => setContentState(clamp(v)), [clamp]);
    const [focused, setFocused] = useState(false);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const contentRef = useRef(content);
    useEffect(() => {
        contentRef.current = content;
    }, [content]);
    const valueRef = useRef(value);
    useEffect(() => {
        valueRef.current = value;
    }, [value]);
    const onSaveRef = useRef(onSave);
    useEffect(() => {
        onSaveRef.current = onSave;
    }, [onSave]);
    const focusValueRef = useRef(value);
    const draftBaseRef = useRef<string | null>(null);
    const pendingRef = useRef<string | null>(null);
    const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (pendingRef.current !== null) {
            if (value !== pendingRef.current) return;
            pendingRef.current = null;
        }
        // eslint-disable-next-line react-hooks/set-state-in-effect
        if (!focused) setContent(value);
    }, [value, focused, setContent]);

    useEffect(() => {
        const timeout = setTimeout(() => {
            pendingRef.current = null;
        }, 8000);
        return () => clearTimeout(timeout);
    }, [value]);

    useEffect(
        () => () => {
            if (blurTimerRef.current !== null) clearTimeout(blurTimerRef.current);
        },
        [],
    );

    const handleFocus = useCallback(() => {
        focusValueRef.current = draftBaseRef.current ?? valueRef.current;
        draftBaseRef.current = null;
        setFocused(true);
        if (blurTimerRef.current !== null) {
            clearTimeout(blurTimerRef.current);
            blurTimerRef.current = null;
        }
        pendingRef.current = null;
    }, []);

    const handleBlur = useCallback(() => {
        setFocused(false);
        const current = contentRef.current;
        const expected = focusValueRef.current;
        if (current !== expected && current !== valueRef.current) pendingRef.current = current;
        blurTimerRef.current = setTimeout(() => {
            blurTimerRef.current = null;
            if (current !== expected && current !== valueRef.current) onSaveRef.current(current, expected);
        }, debounceMs);
    }, [debounceMs]);

    const focusTextarea = useCallback(() => {
        setFocused(true);
        setTimeout(() => {
            const ta = textareaRef.current;
            if (!ta) return;
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
        }, 0);
    }, []);

    const restoreDraft = useCallback(
        (text: string, base: string) => {
            draftBaseRef.current = base;
            setContent(text);
            focusTextarea();
        },
        [setContent, focusTextarea],
    );

    return { content, setContent, focused, textareaRef, handleFocus, handleBlur, focusTextarea, restoreDraft };
}
