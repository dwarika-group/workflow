export const HOLIDAYS_LIST_KEY = (order: string, currentYear: number, year?: number): string =>
    `v1:timetables:holidays:list:${currentYear}:${year ?? 'all'}:${order}`;

export const HOLIDAY_ITEM_KEY = (id: string): string => `v1:timetables:holidays:item:${id}`;

export const HOLIDAY_LIST_SELECT = {
    id: true,
    name_id: true,
    date: true,
    status: true,
    holiday_name: { select: { name: true } },
};
