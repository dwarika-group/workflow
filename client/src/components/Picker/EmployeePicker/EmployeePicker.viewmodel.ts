import { useMemo } from 'react';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { getAssignableOptions } from './EmployeePicker.model';
import type { EmployeePickerProps } from './EmployeePicker.types';

export function useEmployeePickerViewModel({
    options: optionsProp,
    filterIds,
    filterType,
    filterMode,
}: Pick<EmployeePickerProps, 'options' | 'filterIds' | 'filterType' | 'filterMode'>) {
    const { employees } = useEmployeeContext();
    const options = useMemo(
        () => getAssignableOptions(optionsProp ?? employees, filterIds, filterType, filterMode),
        [optionsProp, employees, filterIds, filterType, filterMode],
    );

    return { options };
}
