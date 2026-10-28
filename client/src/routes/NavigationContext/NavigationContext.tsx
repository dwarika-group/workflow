import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useNavigationViewModel } from './NavigationContext.viewmodel';
import type { NavigationContextValue } from './NavigationContext.types';

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useNavigationContext() {
    const ctx = useContext(NavigationContext);
    if (!ctx) throw new Error('useNavigationContext must be used within NavigationProvider');
    return ctx;
}

export function NavigationProvider({ children }: { children: ReactNode }) {
    const value = useNavigationViewModel();

    return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}
