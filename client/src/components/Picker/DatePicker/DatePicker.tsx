import { forwardRef, useMemo } from 'react';
import { MobileDatePicker, LocalizationProvider } from '@mui/x-date-pickers';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import EventIcon from '@mui/icons-material/EventTwoTone';
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDownTwoTone';
import LeftArrowIcon from '@mui/icons-material/KeyboardArrowLeftTwoTone';
import RightArrowIcon from '@mui/icons-material/KeyboardArrowRightTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { Box } from '@mui/material';
import type { IconButtonProps } from '@mui/material';
import { TooltipButton } from 'components';
import { hiddenDialogSx, dialogZIndexSx } from 'components/Dialog/stack';
import { useDatePickerViewModel } from './DatePicker.viewmodel';
import { DEFAULT_DATE_FORMAT, DEFAULT_DATE_LABEL } from './DatePicker.model';
import type { DatePickerProps } from './DatePicker.types';

const slot = (label: string) =>
    forwardRef<HTMLButtonElement, IconButtonProps>((props, ref) => (
        <TooltipButton ref={ref} label={label} {...props} />
    ));

const openPickerButton = slot('Calendar');
const previousIconButton = slot('Previous month');
const nextIconButton = slot('Next month');
const switchViewButton = slot('Select year');

export function DatePicker({
    slots: callerSlots,
    slotProps: callerSlotProps,
    localeText,
    format = DEFAULT_DATE_FORMAT,
    label = DEFAULT_DATE_LABEL,
    open: controlledOpen,
    onOpen: callerOnOpen,
    onClose: callerOnClose,
    onDelete,
    onRangeChange,
    shouldDisableRangeEnd,
    shouldDisableDate,
    deleteLabel = 'Delete',
    deleteDisabled = false,
    ...props
}: DatePickerProps) {
    const {
        effectiveOpen,
        callerTextField,
        restSlotProps,
        suppressed,
        handleOpen,
        handleClose,
        handleTransitionExited,
        rangeProps,
        rangeStart,
    } = useDatePickerViewModel({
        slotProps: callerSlotProps,
        open: controlledOpen,
        onOpen: callerOnOpen,
        onClose: callerOnClose,
        onRangeChange,
        shouldDisableDate,
        shouldDisableRangeEnd,
    });

    const openPickerButtonWithDelete = useMemo(
        () =>
            forwardRef<HTMLButtonElement, IconButtonProps>((btnProps, ref) => (
                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                    <TooltipButton ref={ref} label="Calendar" {...btnProps} edge={false} />
                    <TooltipButton
                        label={deleteLabel}
                        aria-label={deleteLabel.toLowerCase()}
                        color="error"
                        edge="end"
                        disabled={deleteDisabled}
                        onClick={onDelete}
                        onMouseDown={(e) => e.preventDefault()}
                    >
                        <DeleteIcon fontSize="inherit" />
                    </TooltipButton>
                </Box>
            )),
        [deleteLabel, deleteDisabled, onDelete],
    );

    return (
        <LocalizationProvider
            dateAdapter={AdapterDayjs}
            localeText={{
                okButtonLabel: 'Save',
                ...(onRangeChange && {
                    datePickerToolbarTitle: rangeStart ? 'Select an end date' : 'Select a start date',
                }),
                ...localeText,
            }}
        >
            <MobileDatePicker
                format={format}
                label={label}
                sx={{ flex: 1 }}
                open={effectiveOpen}
                slots={{
                    openPickerIcon: EventIcon,
                    openPickerButton: onDelete ? openPickerButtonWithDelete : openPickerButton,
                    previousIconButton,
                    nextIconButton,
                    switchViewButton,
                    switchViewIcon: ArrowDropDownIcon,
                    leftArrowIcon: LeftArrowIcon,
                    rightArrowIcon: RightArrowIcon,
                    ...callerSlots,
                }}
                slotProps={{
                    inputAdornment: { sx: { mr: 0.9 } },
                    textField: { required: true, ...callerTextField },
                    ...restSlotProps,
                    ...(onRangeChange && {
                        mobileTransition: { ...restSlotProps.mobileTransition, onExited: handleTransitionExited },
                    }),
                    dialog: {
                        sx: dialogZIndexSx,
                        ...(onRangeChange && { onClose: handleClose }),
                        slotProps: {
                            paper: { sx: suppressed ? hiddenDialogSx : {} },
                            backdrop: { sx: suppressed ? hiddenDialogSx : {} },
                        },
                    },
                }}
                shouldDisableDate={shouldDisableDate}
                onOpen={handleOpen}
                onClose={handleClose}
                {...props}
                {...rangeProps}
            />
        </LocalizationProvider>
    );
}
