export const OFFICE_CALENDAR_KEY = 'v1:timetables:calendar:item:office';
export const LEAVE_CALENDAR_KEY = (employeeId: string): string => `v1:timetables:calendar:item:leaves:${employeeId}`;
