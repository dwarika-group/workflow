import { useCalendarContext } from 'providers/CalendarProvider';
import { getEmployeeAvailability, useEmployeeContext } from 'providers/EmployeeProvider';
import dayjs from 'utils/dayjs';

export function useUnavailableDoer() {
    const calendar = useCalendarContext();
    const { getEmployeeById } = useEmployeeContext();
    return (employeeId: string) =>
        getEmployeeAvailability(calendar, dayjs(), getEmployeeById(employeeId) ?? { id: employeeId }).unavailable;
}
