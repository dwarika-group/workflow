import { useState } from 'react';
import type { Dayjs } from 'dayjs';
import { renderDateViewCalendar } from '@mui/x-date-pickers/dateViewRenderers';
import { useDialogItemOpen } from 'components/Dialog/itemBinding';
import { useDialogStackVisibility } from 'components/Dialog/stack';
import type { DatePickerProps } from './DatePicker.types';

export function useDatePickerViewModel({
    slotProps: callerSlotProps,
    open: controlledOpen,
    onOpen: callerOnOpen,
    onClose: callerOnClose,
    onRangeChange,
    shouldDisableDate,
    shouldDisableRangeEnd,
}: Pick<
    DatePickerProps,
    'slotProps' | 'open' | 'onOpen' | 'onClose' | 'onRangeChange' | 'shouldDisableDate' | 'shouldDisableRangeEnd'
>) {
    const { textField: callerTextField, ...restSlotProps } = callerSlotProps ?? {};

    const [switchingRangeStep, setSwitchingRangeStep] = useState(false);
    const [rangeStart, setRangeStart] = useState<Dayjs | null>(null);
    const [uncontrolledOpen, setUncontrolledOpen] = useState(false);

    const handleOpen = () => {
        setUncontrolledOpen(true);
        callerOnOpen?.();
    };

    const handleClose = () => {
        setSwitchingRangeStep(false);
        setUncontrolledOpen(false);
        setRangeStart(null);
        callerOnClose?.();
    };

    const effectiveOpen = useDialogItemOpen((controlledOpen ?? uncontrolledOpen) && !switchingRangeStep, handleClose);
    const suppressed = useDialogStackVisibility(effectiveOpen);

    const handleTransitionExited = () => {
        if (switchingRangeStep) setSwitchingRangeStep(false);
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
              shouldDisableDate: (day) =>
                  !!shouldDisableDate?.(day) || (!!rangeStart && !!shouldDisableRangeEnd?.(rangeStart, day)),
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
                              if (rangeStart) {
                                  if (!shouldDisableRangeEnd?.(rangeStart, day)) emitRange(rangeStart, day);
                              } else {
                                  setRangeStart(day);
                                  setSwitchingRangeStep(true);
                              }
                          },
                      }),
              },
          }
        : {};

    return {
        effectiveOpen,
        callerTextField,
        restSlotProps,
        suppressed,
        handleOpen,
        handleClose,
        handleTransitionExited,
        rangeProps,
        rangeStart,
    };
}
