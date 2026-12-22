import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ToastStack } from './ToastStack';
import { useIsDesktop } from 'hooks/useResponsive';
import { toastStackClearance } from './ToastStack.model';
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

export function useToastStackClearance() {
    const stack = useContext(ToastStackContext);
    const isMobile = !useIsDesktop();
    return stack ? toastStackClearance(stack.queue, stack.cardHeights, isMobile) : 0;
}

export function ToastViewport() {
    const stack = useContext(ToastStackContext);
    return stack && <ToastStack {...stack} />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const { enqueue, heldModules, stack } = useToastViewModel();
    const value = useMemo(() => ({ enqueue }), [enqueue]);
    const [cardHeights, setCardHeights] = useState<readonly [number, number]>([0, 0]);
    const onCardHeight = useCallback(
        (channel: number, height: number) =>
            setCardHeights((current) => {
                if (current[channel] === height) return current;
                return channel === 0 ? [height, current[1]] : [current[0], height];
            }),
        [],
    );
    const stackValue = useMemo(() => ({ ...stack, cardHeights, onCardHeight }), [stack, cardHeights, onCardHeight]);

    return (
        <ToastContext.Provider value={value}>
            <HeldModulesContext.Provider value={heldModules}>
                <ToastStackContext.Provider value={stackValue}>{children}</ToastStackContext.Provider>
            </HeldModulesContext.Provider>
        </ToastContext.Provider>
    );
}
