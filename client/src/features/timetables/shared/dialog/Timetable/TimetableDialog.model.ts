import { getStatusOptions } from 'features/timetables/shared/utility/statusOptions';
import type { DayStatus } from 'features/timetables/shared/utility/types';

export const STATUS_OPTIONS = getStatusOptions(['LEAVE', 'ON_DUTY']) as { value: DayStatus; label: string }[];
