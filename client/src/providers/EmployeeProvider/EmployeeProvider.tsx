import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useEmployeeViewModel } from './EmployeeProvider.viewmodel';
import type { EmployeeContextValue } from './EmployeeProvider.types';
import { EmployeePresenceProvider } from './EmployeePresenceProvider';

const EmployeeContext = createContext<EmployeeContextValue | null>(null);

export function useEmployeeContext() {
    const ctx = useContext(EmployeeContext);
    if (!ctx) throw new Error('useEmployeeContext must be used within EmployeeProvider');
    return ctx;
}

export function EmployeeProvider({ children }: { children: ReactNode }) {
    const value = useEmployeeViewModel();

    return (
        <EmployeeContext.Provider value={value}>
            <EmployeePresenceProvider employees={value.employees}>{children}</EmployeePresenceProvider>
        </EmployeeContext.Provider>
    );
}
