export const WEEKS_LIST_KEY = 'v1:timetables:weeks:list';

export const WEEK_ITEM_KEY = (id: string): string => `v1:timetables:weeks:item:${id}`;

export const WEEK_LIST_SELECT = {
    id: true,
    day: true,
    status: true,
};
