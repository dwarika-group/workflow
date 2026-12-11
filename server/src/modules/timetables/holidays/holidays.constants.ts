export const HOLIDAYS_IDS_KEY = (order: string, year?: number): string =>
    `timetables:holidays:list:${year ?? 'throughout'}:${order}`;

export const HOLIDAY_KEY = (id: string): string => `timetables:holidays:${id}:v5`;

export const HOLIDAY_LIST_SELECT = {
    id: true,
    name_id: true,
    date: true,
    status: true,
    holiday_name: { select: { name: true } },
};
