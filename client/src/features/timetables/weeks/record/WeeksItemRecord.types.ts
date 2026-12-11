import type { WeekSchedule, WeekDay } from 'features/timetables/shared/utility/types';

export interface WeeksItemRecordProps {
    schedule: WeekSchedule;
    descending?: boolean;
    query: string;
    canWrite: boolean;
    onModify: (day: WeekDay) => void;
    pendingIds?: Set<string>;
}
