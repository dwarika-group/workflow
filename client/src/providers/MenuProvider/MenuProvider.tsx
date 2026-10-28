import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { NavigationProvider } from 'routes/NavigationContext';
import { useMenuViewModel } from './MenuProvider.viewmodel';
import type { MenuContextValue } from './MenuProvider.types';

const MenuContext = createContext<MenuContextValue | null>(null);

export function useMenuContext() {
    const ctx = useContext(MenuContext);
    if (!ctx) throw new Error('useMenuContext must be within MenuProvider');
    return ctx;
}

export function MenuProvider({ children }: { children: ReactNode }) {
    const value = useMenuViewModel();

    return (
        <NavigationProvider>
            <MenuContext.Provider value={value}>{children}</MenuContext.Provider>
        </NavigationProvider>
    );
}
