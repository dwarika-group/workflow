import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ToastStack } from './ToastStack';
import { useToastViewModel } from './ToastProvider.viewmodel';
import type { ToastContextValue } from './ToastProvider.types';

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToastContext() {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToastContext must be used within ToastProvider');
    return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const { enqueue, stack } = useToastViewModel();
    const value = useMemo(() => ({ enqueue }), [enqueue]);

    return (
        <ToastContext.Provider value={value}>
            {children}
            <ToastStack {...stack} />
        </ToastContext.Provider>
    );
}
