import { useCallback, useRef, useState } from 'react';
import { ServerValidationError } from 'services/apiClient';

export interface ContentDialogServerErrors {
    serverErrors: Record<string, string[]> | undefined;
    clear: () => void;
    captureFailure: (err: unknown) => void;
    restore: () => void;
}

export function useContentDialogServerErrors(): ContentDialogServerErrors {
    const [serverErrors, setServerErrors] = useState<Record<string, string[]> | undefined>(undefined);
    const pendingRef = useRef<Record<string, string[]> | undefined>(undefined);

    const clear = useCallback(() => {
        pendingRef.current = undefined;
        setServerErrors(undefined);
    }, []);

    const captureFailure = useCallback((err: unknown) => {
        pendingRef.current = err instanceof ServerValidationError ? err.fieldErrors : undefined;
    }, []);

    const restore = useCallback(() => {
        setServerErrors(pendingRef.current);
        pendingRef.current = undefined;
    }, []);

    return { serverErrors, clear, captureFailure, restore };
}

export const serverFieldErrorsOf = (err: unknown): Record<string, string[]> | undefined =>
    err instanceof ServerValidationError ? err.fieldErrors : undefined;
