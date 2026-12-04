import type { Dayjs } from 'dayjs';
import type { MobileDatePickerProps } from '@mui/x-date-pickers/MobileDatePicker';

export type DatePickerProps = MobileDatePickerProps & {
    onRangeChange?: (first: Dayjs, last: Dayjs) => void;
    onDelete?: () => void;
    deleteLabel?: string;
    deleteDisabled?: boolean;
};
