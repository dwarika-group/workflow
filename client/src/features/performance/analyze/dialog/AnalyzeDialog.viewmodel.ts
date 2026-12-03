import { useState, useEffect, useMemo } from 'react';
import {
    RANGE_OPTIONS,
    HIDE_OUTSIDE_MONTH_RANGES,
    buildShouldDisableDate,
    buildShouldDisableMonth,
    getDefaultDate,
} from 'features/performance/analyze/utility/ranges';
import type { RangeValue, RangeOption } from 'features/performance/analyze/utility/ranges';
import type { Employee } from 'providers/EmployeeProvider';
import type { AnalyzeDialogProps } from './AnalyzeDialog.types';

export function useAnalyzeDialogViewModel({
    isOpen,
    initial,
    canChangeEmployee = true,
}: Pick<AnalyzeDialogProps, 'isOpen' | 'initial' | 'canChangeEmployee'>) {
    const [draftEmployee, setEmployee] = useState<Employee | null>();
    const employee = draftEmployee === undefined ? initial.employee : draftEmployee;
    const [range, setRange] = useState<RangeOption>(initial.range);
    const [date, setDate] = useState(initial.date);
    const initialRef = useMemo(() => ({ current: initial }), [initial]);

    const pickedEmployee = canChangeEmployee ? employee : initial.employee;

    useEffect(() => {
        if (!isOpen) return;
        setEmployee(undefined);
        setRange(initial.range);
        setDate(initial.date);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const rangeValue = range.value;
    const shouldDisableDate = buildShouldDisableDate(rangeValue);
    const shouldDisableMonth = buildShouldDisableMonth(rangeValue);
    const hideOutsideMonth = HIDE_OUTSIDE_MONTH_RANGES.has(rangeValue);

    const handleRangeChange = (value: RangeValue) => {
        const next = RANGE_OPTIONS.find((o) => o.value === value);
        if (!next) return;
        setRange(next);
        setDate(getDefaultDate(value));
    };

    return {
        employee,
        setEmployee,
        range,
        date,
        setDate,
        initialRef,
        pickedEmployee,
        shouldDisableDate,
        shouldDisableMonth,
        hideOutsideMonth,
        handleRangeChange,
    };
}
