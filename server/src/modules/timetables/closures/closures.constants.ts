export const CLOSURES_LIST_KEY = (order: string, year?: number): string =>
    `v1:timetables:closures:list:${year ?? 'throughout'}:${order}`;

export const CLOSURES_LIST_PATTERN = 'v1:timetables:closures:list:*';

export const CLOSURE_ITEM_KEY = (id: string): string => `v1:timetables:closures:item:${id}`;

export const CLOSURE_LIST_SELECT = {
    id: true,
    employee_id: true,
    note: true,
    date: true,
    status: true,
};
