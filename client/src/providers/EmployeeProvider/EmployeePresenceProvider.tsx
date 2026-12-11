import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { Employee } from './EmployeeProvider.types';
import { getEmployeePresence, getEmployeePresenceLabel, PRESENCE_REFRESH_MS } from './employeePresence';
import type { EmployeePresence } from './employeePresence';

interface EmployeePresenceDetails {
    status: EmployeePresence;
    label: string;
}

const OFFLINE_PRESENCE: EmployeePresenceDetails = { status: 'offline', label: 'Offline' };
const PresenceContext = createContext<ReadonlyMap<string, EmployeePresenceDetails>>(new Map());

export function useEmployeePresenceRegistry() {
    return useContext(PresenceContext);
}

export function useEmployeePresenceDetails(employeeId: string | undefined): EmployeePresenceDetails {
    const presence = useContext(PresenceContext);
    return (employeeId && presence.get(employeeId)) || OFFLINE_PRESENCE;
}

export function useEmployeePresence(employeeId: string | undefined): EmployeePresence {
    return useEmployeePresenceDetails(employeeId).status;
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
        () =>
            new Map(
                employees.map((employee) => [
                    employee.id,
                    {
                        status: getEmployeePresence(employee.activity, now),
                        label: getEmployeePresenceLabel(employee.activity, now),
                    },
                ]),
            ),
        [employees, now],
    );

    return <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>;
}
