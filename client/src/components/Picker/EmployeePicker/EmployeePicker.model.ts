import { compareEmployeesByDepartmentAndName } from 'utils/employeeOrder';
import type { Employee } from 'providers/EmployeeProvider';
import type { EmployeePickerFilterMode, EmployeePickerFilterType, EmployeePickerProps } from './EmployeePicker.types';

function isIdMatched(id: string, filterIds: string[], filterType: EmployeePickerFilterType): boolean {
    const inList = filterIds.includes(id);
    return filterType === 'blacklist' ? inList : !inList;
}

export function getAssignableOptions(
    options: Employee[],
    filterIds?: string[],
    filterType: EmployeePickerFilterType = 'blacklist',
    filterMode: EmployeePickerFilterMode = 'disabled',
): Employee[] {
    const active = options.filter((e) => !e.is_deleted && !e.is_pending);
    const kept =
        filterIds && filterMode === 'removed'
            ? active.filter((e) => !isIdMatched(e.id, filterIds, filterType))
            : active;
    return kept.sort(compareEmployeesByDepartmentAndName);
}

export function isOptionDisabled(
    employee: Employee,
    filterIds?: string[],
    filterType: EmployeePickerFilterType = 'blacklist',
    filterMode: EmployeePickerFilterMode = 'disabled',
): boolean {
    if (!filterIds || filterMode !== 'disabled') return false;
    return isIdMatched(employee.id, filterIds, filterType);
}

export function toggleGroupEmployees(value: Employee[], selectableOpts: Employee[]): Employee[] {
    const allSelected = selectableOpts.length > 0 && selectableOpts.every((o) => value.some((v) => v.id === o.id));
    if (allSelected) return value.filter((r) => !selectableOpts.some((o) => o.id === r.id));
    return [...value, ...selectableOpts.filter((o) => !value.some((r) => r.id === o.id))];
}

export function getPreviewNames(props: EmployeePickerProps): string[] {
    if (props.names) return props.names;
    return props.pickerMode === 'multiple' ? props.value.map((e) => e.name) : props.value ? [props.value.name] : [];
}

export function withLiveValue(props: EmployeePickerProps, liveById: Map<string, Employee>): EmployeePickerProps {
    const live = (employee: Employee) => liveById.get(employee.id) ?? employee;
    if (props.pickerMode === 'multiple') return { ...props, value: props.value.map(live) };
    return { ...props, value: props.value ? live(props.value) : null };
}
