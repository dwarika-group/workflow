import { useRef, useState } from 'react';
import { useCalendarContext } from 'providers/CalendarProvider';
import dayjs, { getDateDialogRange, getNextAvailableDate } from 'utils/dayjs';
import { isPastChecklistTask } from 'features/checklists/utility/functions';
import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

import { MAX_REMARKS_CHARS } from '@shared/checklist-limits';

export { MAX_REMARKS_CHARS };
const TITLES = { remarks: 'Remarks', revision: 'Request revision', postpone: 'Postpone task' } as const;

export interface ChecklistRemarksDraft {
    key: number;
    task: TaskItemData;
    type: keyof typeof TITLES;
    values?: { remarks: string; date: string | null };
}

export function useChecklistRemarksViewModel(draft: ChecklistRemarksDraft, employeeId: string) {
    const { closedDates, leaveDates } = useCalendarContext();
    const { task, type } = draft;
    const postponing = type === 'postpone';
    const originalDate = task.planned_at.slice(0, 10);
    const doerId = task.kind === 'delegated' ? task.doer_id : employeeId;
    const [calendar] = useState(() => {
        const today = dayjs().startOf('day');
        const overdue = isPastChecklistTask(originalDate);
        const range = getDateDialogRange();
        const nextDate = dayjs(originalDate).add(1, 'day');
        return {
            today,
            overdue,
            minDate: overdue ? dayjs('1900-01-01') : nextDate.isAfter(range.minDate, 'day') ? nextDate : range.minDate,
            maxDate: overdue ? today.add(6, 'day') : range.maxDate,
            closedDates,
            leaveDates,
        };
    });
    const shouldDisableDate = (day: ReturnType<typeof dayjs>) => {
        const date = day.format('YYYY-MM-DD');
        return (
            date === originalDate ||
            calendar.closedDates.has(date) ||
            (calendar.leaveDates.get(date)?.has(doerId) ?? false)
        );
    };
    const [date, setDate] = useState(() => {
        if (!postponing) return null;
        if (draft.values) return draft.values.date ? dayjs(draft.values.date) : null;
        return getNextAvailableDate(
            calendar.overdue ? calendar.today : calendar.minDate,
            calendar.maxDate,
            shouldDisableDate,
        );
    });
    const [remarks, setRemarks] = useState(draft.values?.remarks ?? task.remarks ?? '');
    const initialRef = useRef({ remarks: task.remarks ?? '', date: postponing ? originalDate : null });
    const dateValid =
        !!date?.isValid() &&
        !date.isBefore(calendar.minDate, 'day') &&
        !date.isAfter(calendar.maxDate, 'day') &&
        !shouldDisableDate(date);
    const values = { remarks, date: dateValid ? date!.format('YYYY-MM-DD') : null };
    const current = { ...values, remarks: remarks.trim() };
    const remarksRequired = type === 'remarks';
    const valid =
        remarks.length <= MAX_REMARKS_CHARS &&
        (!remarksRequired || current.remarks.length > 0) &&
        (!postponing || dateValid);

    return {
        title: TITLES[type],
        remarksRequired,
        postponing,
        calendar,
        date,
        dateValid,
        setDate,
        shouldDisableDate,
        remarks,
        setRemarks,
        current,
        values,
        valid,
        initialRef,
    };
}
