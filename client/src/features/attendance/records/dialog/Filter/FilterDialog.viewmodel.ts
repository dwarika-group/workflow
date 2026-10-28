import { useState, useEffect, useRef } from 'react';
import type { Employee } from 'providers/EmployeeProvider';
import { isFieldsValid } from 'components';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import type { FilterDialogProps } from './FilterDialog.types';

export function useFilterDialogViewModel({
    isOpen,
    initial,
    deviceOptions,
    onApply,
}: Pick<FilterDialogProps, 'isOpen' | 'initial' | 'deviceOptions' | 'onApply'>) {
    const [employee, setEmployee] = useState<Employee | null>(initial.employee);
    const [device, setDevice] = useState<AttendanceDevice | null>(initial.device);
    const [month, setMonth] = useState(initial.month);
    const [year, setYear] = useState(initial.year);
    const [attemptedSave, setAttemptedSave] = useState(false);
    const initialRef = useRef(initial);

    useEffect(() => {
        if (isOpen) {
            setEmployee(initial.employee);
            setDevice(initial.device);
            setMonth(initial.month);
            setYear(initial.year);
            setAttemptedSave(false);
            initialRef.current = initial;
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    useEffect(() => {
        if (isOpen && !device && deviceOptions.length > 0) {
            setDevice(deviceOptions[0]);
        }
    }, [isOpen, device, deviceOptions]);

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
