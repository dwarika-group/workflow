import type { ReactNode } from 'react';
import type { AttendanceAverages } from 'features/attendance/shared/service/AttendanceService';

export interface PairItem {
    label: string;
    value: string;
    color: string;
    icon: ReactNode;
}

export interface DeviceAverageCardProps {
    summary: AttendanceAverages;
    index?: number;
}
