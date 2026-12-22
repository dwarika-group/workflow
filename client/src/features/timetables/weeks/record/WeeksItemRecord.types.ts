import type { WeekSchedule, WeekDay } from 'features/timetables/shared/utility/types';

export interface WeeksItemRecordProps {
    schedule: WeekSchedule;
    descending?: boolean;
    query: string;
    canWrite: boolean;
    resetKey?: string;
    onModify: (day: WeekDay) => void;
    pendingIds?: Set<string>;
}
