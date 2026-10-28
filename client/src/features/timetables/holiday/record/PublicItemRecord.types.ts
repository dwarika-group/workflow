import type { HolidayItem } from 'features/timetables/shared/utility/types';

export interface PublicItemRecordProps {
    items: HolidayItem[];
    canWrite: boolean;
    onModify: (id: string) => void;
    pendingIds?: Set<string>;
}
