import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { ToastStack } from './ToastStack';
import { getToastChannels, toastClearance } from './ToastStack.model';
import { useToastViewModel } from './ToastProvider.viewmodel';
import type { ModuleId } from 'routes/NavigationContext';
import type { ToastContextValue } from './ToastProvider.types';
import type { ToastStackProps } from './ToastStack.types';

const ToastContext = createContext<ToastContextValue | null>(null);
const HeldModulesContext = createContext<ModuleId[]>([]);
const ToastStackContext = createContext<ToastStackProps | null>(null);

export function useToastContext() {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToastContext must be used within ToastProvider');
    return ctx;
}

export function useHeldModules() {
    return useContext(HeldModulesContext);
}

export function useToastStackClearance(rowHeight: number) {
    const stack = useContext(ToastStackContext);
    return stack
        ? getToastChannels(stack.queue).reduce(
              (height, channel) => height + toastClearance(channel.length, rowHeight),
              0,
          )
        : 0;
}

export function ToastViewport() {
    const stack = useContext(ToastStackContext);
    return stack && <ToastStack {...stack} />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const { enqueue, heldModules, stack } = useToastViewModel();
    const value = useMemo(() => ({ enqueue }), [enqueue]);

    return (
        <ToastContext.Provider value={value}>
            <HeldModulesContext.Provider value={heldModules}>
                <ToastStackContext.Provider value={stack}>{children}</ToastStackContext.Provider>
            </HeldModulesContext.Provider>
        </ToastContext.Provider>
    );
}
