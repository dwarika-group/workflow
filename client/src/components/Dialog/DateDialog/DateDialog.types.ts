import type { Dayjs } from 'dayjs';

export interface DateDialogProps {
    isOpen: boolean;
    onConfirm: (date: Dayjs) => void;
    onCancel: () => void;
    shouldDisableDate?: (day: Dayjs) => boolean;
    afterDate?: Dayjs;
    initialDate?: Dayjs;
    dateRange?: { minDate: Dayjs; maxDate: Dayjs };
}
