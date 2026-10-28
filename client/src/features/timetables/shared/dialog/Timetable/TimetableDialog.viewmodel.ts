import { useState, useEffect, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import type { DayStatus } from 'features/timetables/shared/utility/types';
import type { TimetableDialogProps } from './TimetableDialog.types';

export function useTimetableDialogViewModel({ isOpen, status }: Pick<TimetableDialogProps, 'isOpen' | 'status'>) {
    const [value, setValue] = useState<DayStatus>(status);
    const initialRef = useRef<DayStatus>(status);
    const syncVersion = useDialogSourceSync({ isOpen, source: status, isDirty: () => value !== initialRef.current });

    useEffect(() => {
        if (!isOpen) return;
        setValue(status);
        initialRef.current = status;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    return { value, setValue, initialRef };
}
