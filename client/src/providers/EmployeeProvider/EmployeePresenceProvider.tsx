import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Employee } from './EmployeeProvider.types';
import { getEmployeePresence, PRESENCE_REFRESH_MS } from './employeePresence';
import type { EmployeePresence } from './employeePresence';

const PresenceContext = createContext<ReadonlyMap<string, EmployeePresence>>(new Map());

export function useEmployeePresence(employeeId: string | undefined): EmployeePresence {
    const presence = useContext(PresenceContext);
    return (employeeId && presence.get(employeeId)) || 'offline';
}

export function EmployeePresenceProvider({ employees, children }: { employees: Employee[]; children: ReactNode }) {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const refresh = () => setNow(Date.now());
        const timer = window.setInterval(refresh, PRESENCE_REFRESH_MS);
        // Recompute immediately after a suspended/hidden tab is brought back.
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    const presence = useMemo(
        () => new Map(employees.map((employee) => [employee.id, getEmployeePresence(employee.activity, now)])),
        [employees, now],
    );

    return <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>;
}
