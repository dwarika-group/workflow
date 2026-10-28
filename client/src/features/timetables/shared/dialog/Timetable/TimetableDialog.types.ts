import type { DayStatus } from 'features/timetables/shared/utility/types';

export interface TimetableDialogProps {
    isOpen: boolean;
    title: string;
    status: DayStatus;
    forceEnable?: boolean;
    onConfirm: (status: DayStatus) => void;
    onCancel: () => void;
}
