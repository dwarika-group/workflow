import { useState, useEffect, useMemo } from 'react';
import type { Employee } from 'providers/EmployeeProvider';
import { isFieldsValid } from 'components';
import type { AttendanceDeviceOption } from 'features/attendance/shared/service/AttendanceService';
import type { FilterDialogProps } from './FilterDialog.types';

export function useFilterDialogViewModel({
    isOpen,
    initial,
    onApply,
}: Pick<FilterDialogProps, 'isOpen' | 'initial' | 'onApply'>) {
    const [pickedEmployee, setEmployee] = useState<Employee | null>();
    const [pickedDevice, setDevice] = useState<AttendanceDeviceOption | null>();
    const employee = pickedEmployee === undefined ? initial.employee : pickedEmployee;
    const device = pickedDevice === undefined ? initial.device : pickedDevice;
    const [month, setMonth] = useState(initial.month);
    const [year, setYear] = useState(initial.year);
    const [attemptedSave, setAttemptedSave] = useState(false);
    const initialRef = useMemo(() => ({ current: initial }), [initial]);

    useEffect(() => {
        if (isOpen) {
            setEmployee(undefined);
            setDevice(undefined);
            setMonth(initial.month);
            setYear(initial.year);
            setAttemptedSave(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const deviceError = attemptedSave && device === null;

    const handleConfirm = () => {
        if (!isFieldsValid([employee, device, month, year])) {
            setAttemptedSave(true);
            return;
        }
        onApply({ employee, device, month, year });
    };

    return {
        employee,
        setEmployee,
        device,
        setDevice,
        month,
        setMonth,
        year,
        setYear,
        initialRef,
        deviceError,
        handleConfirm,
    };
}
