import { getStatusOptions } from 'features/timetables/shared/utility/statusOptions';
import type { LeaveStatus } from './LeaveDialog.types';

export const STATUS_OPTIONS = getStatusOptions(['OPEN', 'CLOSED']) as { value: LeaveStatus; label: string }[];

export const MIN_NOTE_CHARS = 10;
