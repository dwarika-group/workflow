import type { WeekDay } from 'features/timetables/shared/utility/types';
import { WEEK_DAY_LABELS } from 'features/timetables/shared/utility/weekDayLabels';

const days: WeekDay[] = [0, 1, 2, 3, 4, 5, 6];
export const DAYS = days.map((key) => ({ key, label: WEEK_DAY_LABELS[key] }));
