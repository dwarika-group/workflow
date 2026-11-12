import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceItemProps {
    item: AttendanceDevice;
    isMenuOpen: boolean;
    index?: number;
    pending?: boolean;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
