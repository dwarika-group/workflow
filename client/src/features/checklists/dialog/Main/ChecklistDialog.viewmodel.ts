import { useState, useRef, useEffect, useMemo } from 'react';
import dayjs, { getNextAvailableDate, getPlanningDateRange } from 'utils/dayjs';
import type { Dayjs } from 'dayjs';
import { useAuthContext } from 'providers/AuthProvider';
import { useEmployeeContext, isEmployeeOffDuty } from 'providers/EmployeeProvider';
import type { Employee } from 'providers/EmployeeProvider';
import { useContentDialogRows } from 'components';
import type { Frequency } from 'components';
import { useCalendarContext } from 'providers/CalendarProvider';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { MAX_TASK_ASSIGNMENTS, MAX_TASK_CHARS, MIN_TASK_CHARS } from './ChecklistDialog.model';
import type { TaskProps, TaskData, TaskInput, InitialForm } from './ChecklistDialog.types';

const emptyTaskInput = (): TaskInput => ({ text: '', priority: 'LOW' });

function extractRowErrors(flat: Record<string, string>): Record<number, Record<string, string>> {
    const rows: Record<number, Record<string, string>> = {};
    for (const [path, message] of Object.entries(flat)) {
        const [indexStr, ...rest] = path.split('.');
        if (!indexStr || !/^\d+$/.test(indexStr)) continue;
        (rows[Number(indexStr)] ??= {})[rest.join('.')] = message;
    }
    return rows;
}

export function useChecklistDialogViewModel({
    typeId,
    textData,
    initialData,
    isOpen,
    serverFieldErrors,
}: Pick<TaskProps, 'typeId' | 'textData' | 'initialData' | 'isOpen' | 'serverFieldErrors'>) {
    const { employees } = useEmployeeContext();
    const { user } = useAuthContext();
    const lockedDoer: Employee | undefined = useMemo(
        () =>
            user
                ? (employees.find((e) => e.id === user.id) ?? {
                      id: user.id,
                      name: user.name,
                      designation: user.designation,
                      avatar_url: user.avatar_url,
                      phone_code: '',
                      phone: '',
                      permissions: [],
                  })
                : undefined,
        [user, employees],
    );
    const isRepeating = typeId === 2;
    const isDelegated = typeId === 3;
    const defaultDoer = !isDelegated && lockedDoer ? [lockedDoer] : [];

    const { closedDates, leaveDates } = useCalendarContext();

    const [doer, setDoer] = useState<Employee[]>(defaultDoer);
    const [doerError, setDoerError] = useState(false);
    const [frequency, setFrequency] = useState<Frequency>('DAILY');
    const [frequencyError, setFrequencyError] = useState(false);
    const rowsApi = useContentDialogRows<TaskInput>({
        createRow: emptyTaskInput,
        initial: [emptyTaskInput()],
        isRowValid: ({ text }) => text.trim().length >= MIN_TASK_CHARS && text.length <= MAX_TASK_CHARS,
    });
    const [selectedDate, setDate] = useState<Dayjs | null | undefined>(undefined);
    const [rowServerErrors, setRowServerErrors] = useState<Record<number, Record<string, string>>>({});
    const [sharedServerErrors, setSharedServerErrors] = useState<Record<string, string>>({});

    const effectiveDoers = useMemo(
        () => (!isDelegated && lockedDoer ? [lockedDoer] : doer),
        [isDelegated, lockedDoer, doer],
    );

    const isUnavailableDate = (day: Dayjs, doers = effectiveDoers) => {
        if (isRepeating && day.isBefore(dayjs(), 'day')) return false;
        const dateStr = day.format('YYYY-MM-DD');
        return closedDates.has(dateStr) || doers.some((d) => leaveDates.get(dateStr)?.has(d.id));
    };
    const today = dayjs();
    const planningRange = getPlanningDateRange(today);
    const defaultDate = (doers: Employee[]) =>
        getNextAvailableDate(
            today,
            planningRange.maxDate,
            (day) =>
                isUnavailableDate(day, doers) ||
                doers.some((d) => d.id !== user?.id && isEmployeeOffDuty(day, d.start_time, d.working_hours)),
        );
    const date = selectedDate === undefined ? defaultDate(effectiveDoers) : selectedDate;

    const onLeaveIds = useMemo(() => {
        if (!date || (isRepeating && date.isBefore(dayjs(), 'day'))) return [];
        const dateStr = date.format('YYYY-MM-DD');
        return effectiveDoers.filter((d) => leaveDates.get(dateStr)?.has(d.id)).map((d) => d.id);
    }, [date, leaveDates, effectiveDoers, isRepeating]);

    const offDutyIds = useMemo(() => {
        if (!date) return [];
        return effectiveDoers
            .filter((d) => d.id !== user?.id && isEmployeeOffDuty(date, d.start_time, d.working_hours))
            .map((d) => d.id);
    }, [date, effectiveDoers, user?.id]);

    const filterIds = useMemo(() => {
        if (!date) return [];
        const dateStr = date.format('YYYY-MM-DD');
        return employees
            .filter(
                (e) =>
                    leaveDates.get(dateStr)?.has(e.id) ||
                    (e.id !== user?.id && isEmployeeOffDuty(date, e.start_time, e.working_hours)),
            )
            .map((e) => e.id);
    }, [date, employees, leaveDates, user?.id]);

    const isDateClosed = useMemo(() => {
        if (!date || (isRepeating && date.isBefore(dayjs(), 'day'))) return false;
        return closedDates.has(date.format('YYYY-MM-DD'));
    }, [date, closedDates, isRepeating]);

    const dateInRange =
        !!date?.isValid() &&
        !date.isBefore(planningRange.minDate, 'day') &&
        !date.isAfter(planningRange.maxDate, 'day');
    const draftNames = rowsApi.rows.map(({ text }) => text.trim().toLowerCase());
    const duplicateRows = draftNames.map((name, index) => !isRepeating && !!name && draftNames.indexOf(name) < index);
    const exceedsAssignmentLimit = rowsApi.rows.length * effectiveDoers.length > MAX_TASK_ASSIGNMENTS;
    const textDataRef = useRef(textData);
    if (isOpen) textDataRef.current = textData;

    const initialFormRef = useRef<InitialForm>({
        inputs: [emptyTaskInput()],
        doerIds: [],
        frequency: 'DAILY',
        dateStr: dayjs().format('YYYY-MM-DD'),
    });

    const resetForm = () => {
        rowsApi.setRows([emptyTaskInput()]);
        rowsApi.setRowErrors([false]);
        setDoer(defaultDoer);
        setDoerError(false);
        setFrequency('DAILY');
        setFrequencyError(false);
        setDate(undefined);
    };

    useEffect(() => {
        if (!isOpen) return;
        if (initialData) {
            const initDoer = initialData.doer ?? [];
            const initFrequency = initialData.frequency ?? 'DAILY';
            const initInputs = initialData.tasks.length > 0 ? [...initialData.tasks] : [emptyTaskInput()];
            setDoer(initDoer);
            setDoerError(false);
            setFrequency(initFrequency);
            setFrequencyError(false);
            rowsApi.setRows(initInputs);
            rowsApi.setRowErrors(initialData.tasks.map(() => false));
            setDate(initialData.date);
            initialFormRef.current = {
                inputs: initInputs,
                doerIds: initDoer.map((e) => e.id).sort(),
                frequency: initFrequency,
                dateStr: initialData.date?.format('YYYY-MM-DD') ?? null,
            };
        } else {
            resetForm();
            initialFormRef.current = {
                inputs: [emptyTaskInput()],
                doerIds: defaultDoer.map((e) => e.id).sort(),
                frequency: 'DAILY',
                dateStr: defaultDate(defaultDoer)?.format('YYYY-MM-DD') ?? null,
            };
        }
        const flat = flattenFieldErrors(serverFieldErrors);
        setRowServerErrors(extractRowErrors(flat));
        setSharedServerErrors({
            ...(flat.doer_id ? { doer_id: flat.doer_id } : {}),
            ...(flat.planned_at ? { planned_at: flat.planned_at } : {}),
            ...(flat.frequency ? { frequency: flat.frequency } : {}),
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        if (initialData) return;
        setDoer(defaultDoer);
        setDoerError(false);
        setFrequency('DAILY');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typeId]);

    const clearRowServerError = (index: number) =>
        setRowServerErrors((prev) => {
            if (!(index in prev)) return prev;
            const next = { ...prev };
            delete next[index];
            return next;
        });

    const handleInputChange = (index: number, value: string) => {
        if (value.length > MAX_TASK_CHARS) return;
        rowsApi.updateRow(index, { text: value });
        if (rowsApi.rowErrors[index]) rowsApi.setRowErrors((prev) => prev.map((e, i) => (i === index ? false : e)));
        clearRowServerError(index);
    };

    const handlePriorityChange = (index: number, priority: TaskInput['priority']) => {
        rowsApi.updateRow(index, { priority });
        clearRowServerError(index);
    };

    const handleRemoveField = (index: number) => {
        rowsApi.removeRow(index);
    };

    const clearSharedServerError = (field: 'doer_id' | 'planned_at' | 'frequency') =>
        setSharedServerErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const [preparing, setPreparing] = useState(false);
    const preparingRef = useRef(false);
    const makeHandleConfirm = (onConfirm: TaskProps['onConfirm']) => async () => {
        if (preparingRef.current) return;
        const newErrors = rowsApi.rows.map(
            ({ text }) => text.trim().length < MIN_TASK_CHARS || text.length > MAX_TASK_CHARS,
        );
        const invalid = newErrors.some(Boolean);
        const noDoer = effectiveDoers.length === 0;
        const noFrequency = isRepeating && !frequency;
        if (invalid) rowsApi.setRowErrors(newErrors);
        if (noDoer) setDoerError(true);
        if (noFrequency) setFrequencyError(true);
        if (invalid || noDoer || noFrequency || duplicateRows.some(Boolean) || exceedsAssignmentLimit) return;
        if (!dateInRange || isDateClosed || onLeaveIds.length > 0 || offDutyIds.length > 0) return;

        const backdated = isRepeating && !!date?.isBefore(dayjs(), 'day');
        if (backdated) {
            preparingRef.current = true;
            setPreparing(true);
        }
        try {
            await onConfirm({
                doer: effectiveDoers,
                frequency: isRepeating ? (frequency as TaskData['frequency']) : null,
                tasks: rowsApi.rows,
                date,
            });
        } finally {
            if (backdated) {
                preparingRef.current = false;
                setPreparing(false);
            }
        }
    };

    const currentForm: InitialForm = {
        inputs: [...rowsApi.rows],
        doerIds: effectiveDoers.map((e) => e.id).sort(),
        frequency,
        dateStr: date?.format('YYYY-MM-DD') ?? null,
    };

    return {
        lockedDoer,
        isRepeating,
        isDelegated,
        doer,
        setDoer,
        doerError,
        setDoerError,
        frequency,
        setFrequency,
        frequencyError,
        setFrequencyError,
        rowsApi,
        date,
        setDate,
        onLeaveIds,
        offDutyIds,
        filterIds,
        isDateClosed,
        shouldDisableDate: isUnavailableDate,
        planningRange,
        dateInRange,
        duplicateRows,
        exceedsAssignmentLimit,
        textDataRef,
        initialFormRef,
        currentForm,
        rowServerErrors,
        sharedServerErrors,
        clearSharedServerError,
        handleInputChange,
        handlePriorityChange,
        handleRemoveField,
        makeHandleConfirm,
        preparing,
    };
}
