import { useState } from 'react';
import { useDialogStackVisibility } from 'components/Dialog/stack';
import type { DatePickerProps } from './DatePicker.types';

export function useDatePickerViewModel({
    slotProps: callerSlotProps,
    open: controlledOpen,
    onOpen: callerOnOpen,
    onClose: callerOnClose,
}: Pick<DatePickerProps, 'slotProps' | 'open' | 'onOpen' | 'onClose'>) {
    const { textField: callerTextField, ...restSlotProps } = callerSlotProps ?? {};

    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const effectiveOpen = controlledOpen ?? uncontrolledOpen;
    const suppressed = useDialogStackVisibility(effectiveOpen);

    const handleOpen = () => {
        setUncontrolledOpen(true);
        callerOnOpen?.();
    };

    const handleClose = () => {
        setUncontrolledOpen(false);
        callerOnClose?.();
    };

    return { callerTextField, restSlotProps, suppressed, handleOpen, handleClose };
}
