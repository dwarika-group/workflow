export const LEAVES_LIST_KEY = (order: string, year?: number): string =>
    `v1:timetables:leaves:list:${year ?? 'throughout'}:${order}`;

export const LEAVES_LIST_PATTERN = 'v1:timetables:leaves:list:*';

export const LEAVE_ITEM_KEY = (id: string): string => `v1:timetables:leaves:item:${id}`;

export const LEAVE_LIST_SELECT = {
    id: true,
    date: true,
    note: true,
    status: true,
    employee_id: true,
};
