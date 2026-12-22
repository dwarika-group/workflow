import type { TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { TimeOrder } from 'utils/sortOrder';

export type RowOrder = TimeOrder;

type OrderedRow = Pick<TaskRow, 'id' | 'serial_number' | 'created_at'>;

export const compareTimelineRows =
    (order: RowOrder) =>
    (a: OrderedRow, b: OrderedRow): number => {
        const ascending =
            a.serial_number - b.serial_number ||
            Date.parse(a.created_at) - Date.parse(b.created_at) ||
            (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
        return order === 'OLD' ? ascending : -ascending;
    };

export const sortTimelineRows = <T extends OrderedRow>(rows: T[], order: RowOrder): T[] =>
    [...rows].sort(compareTimelineRows(order));

export const insertTimelineRow = <T extends OrderedRow>(rows: T[], row: T, order: RowOrder): T[] => {
    const compare = compareTimelineRows(order);
    const index = rows.findIndex((r) => compare(row, r) < 0);
    return index === -1 ? [...rows, row] : [...rows.slice(0, index), row, ...rows.slice(index)];
};
