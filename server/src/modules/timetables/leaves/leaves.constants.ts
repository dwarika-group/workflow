export const LEAVES_IDS_KEY = (order: string, year?: number): string =>
    `timetables:leaves:list:${year ?? 'throughout'}:${order}`;

export const LEAVES_IDS_ALL_PATTERN = 'timetables:leaves:list:*';

export const LEAVE_KEY = (id: string): string => `timetables:leaves:${id}`;

export const LEAVE_LIST_SELECT = {
    id: true,
    date: true,
    note: true,
    status: true,
    employee_id: true,
};
