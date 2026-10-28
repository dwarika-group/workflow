import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';

export interface DeviceItemProps {
    item: AttendanceDevice;
    isMenuOpen: boolean;
    index?: number;
    onMenuOpen: (id: string, anchor: HTMLElement) => void;
}
