import { getStatusOptions } from 'features/timetables/shared/utility/statusOptions';
import type { CustomTimetableStatus } from 'features/timetables/shared/utility/types';

export const STATUS_OPTIONS = getStatusOptions(['OPEN', 'LEAVE', 'ON_DUTY']) as {
    value: CustomTimetableStatus;
    label: string;
}[];

export const MIN_NOTE_CHARS = 10;
