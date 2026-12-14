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
    const focusedRef = useRef(focused);
    useEffect(() => {
        focusedRef.current = focused;
    }, [focused]);
    const onSaveRef = useRef(onSave);
    useEffect(() => {
        onSaveRef.current = onSave;
    }, [onSave]);
    const focusValueRef = useRef(value);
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

    useEffect(() => {
        const flush = () => {
            if (!focusedRef.current) return;
            if (blurTimerRef.current !== null) {
                clearTimeout(blurTimerRef.current);
                blurTimerRef.current = null;
            }
            const current = contentRef.current;
            if (current === focusValueRef.current || current === valueRef.current) return;
            pendingRef.current = current;
            onSaveRef.current(current, focusValueRef.current);
        };
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') flush();
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pagehide', flush);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pagehide', flush);
        };
    }, []);

    const handleFocus = useCallback(() => {
        focusValueRef.current = valueRef.current;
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

    return { content, setContent, focused, textareaRef, handleFocus, handleBlur, focusTextarea };
}
