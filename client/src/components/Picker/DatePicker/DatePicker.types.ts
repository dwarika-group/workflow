import type { MobileDatePickerProps } from '@mui/x-date-pickers/MobileDatePicker';

export type DatePickerProps = MobileDatePickerProps & {
    onDelete?: () => void;
    deleteLabel?: string;
    deleteDisabled?: boolean;
};
