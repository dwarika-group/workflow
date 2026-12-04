import { useState } from 'react';
import type { Dayjs } from 'dayjs';
import { renderDateViewCalendar } from '@mui/x-date-pickers/dateViewRenderers';
import { useDialogStackVisibility } from 'components/Dialog/stack';
import type { DatePickerProps } from './DatePicker.types';

export function useDatePickerViewModel({
    slotProps: callerSlotProps,
    open: controlledOpen,
    onOpen: callerOnOpen,
    onClose: callerOnClose,
    onRangeChange,
}: Pick<DatePickerProps, 'slotProps' | 'open' | 'onOpen' | 'onClose' | 'onRangeChange'>) {
    const { textField: callerTextField, ...restSlotProps } = callerSlotProps ?? {};

    const [rangeStart, setRangeStart] = useState<Dayjs | null>(null);
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
    const effectiveOpen = controlledOpen ?? uncontrolledOpen;
    const suppressed = useDialogStackVisibility(effectiveOpen);

    const handleOpen = () => {
        setUncontrolledOpen(true);
        callerOnOpen?.();
    };

    const handleClose = () => {
        setUncontrolledOpen(false);
        setRangeStart(null);
        callerOnClose?.();
    };

    const emitRange = (first: Dayjs, last: Dayjs) => {
        handleClose();
        if (first.isAfter(last, 'day')) onRangeChange?.(last, first);
        else onRangeChange?.(first, last);
    };

    const rangeProps: Partial<DatePickerProps> = onRangeChange
        ? {
              open: effectiveOpen,
              value: rangeStart,
              closeOnSelect: false,
              onChange: (value, context) => {
                  if (value && context.source === 'field' && !context.validationError) emitRange(value, value);
              },
              onAccept: (value, context) => {
                  if (rangeStart && value?.isSame(rangeStart, 'day') && !context.validationError) {
                      onRangeChange(rangeStart, rangeStart);
                  }
              },
              viewRenderers: {
                  day: (props) =>
                      renderDateViewCalendar({
                          ...props,
                          onChange: (day) => {
                              if (!day) return;
                              if (rangeStart) emitRange(rangeStart, day);
                              else setRangeStart(day);
                          },
                      }),
              },
          }
        : {};

    return { callerTextField, restSlotProps, suppressed, handleOpen, handleClose, rangeProps, rangeStart };
}
