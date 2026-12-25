import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { Employee } from './EmployeeProvider.types';
import { usePresenceClock } from 'hooks/usePresenceClock';
import { getPresenceDetails, OFFLINE_PRESENCE } from 'utils/presence';
import type { PresenceDetails } from 'utils/presence';
import type { EmployeePresence } from './employeePresence';

type EmployeePresenceDetails = PresenceDetails;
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
    const now = usePresenceClock();

    const presence = useMemo(
        () => new Map(employees.map((employee) => [employee.id, getPresenceDetails(employee.activity, now)])),
        [employees, now],
    );

    return <PresenceContext.Provider value={presence}>{children}</PresenceContext.Provider>;
}
