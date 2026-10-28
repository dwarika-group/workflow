import type { CustomTimetable } from 'features/timetables/shared/utility/types';

export interface OfficeItemRecordProps {
    items: CustomTimetable[];
    canWrite: boolean;
    onModify: (id: string) => void;
    onRemove: (id: string) => void;
    pendingAddIds?: Set<string>;
}
