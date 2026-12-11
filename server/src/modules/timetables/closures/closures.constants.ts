export const CLOSURES_IDS_KEY = (order: string, year?: number): string =>
    `timetables:closures:list:${year ?? 'throughout'}:${order}`;

export const CLOSURES_IDS_ALL_PATTERN = 'timetables:closures:list:*';

export const CLOSURE_KEY = (id: string): string => `timetables:closures:item:${id}`;

export const CLOSURE_LIST_SELECT = {
    id: true,
    employee_id: true,
    note: true,
    date: true,
    status: true,
};
