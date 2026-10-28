import type { ReactNode } from 'react';
import type { AttendanceSummary } from 'features/performance/shared/service/PerformanceService';

export interface PairItem {
    label: string;
    value: string;
    color: string;
    icon: ReactNode;
}

export interface AttendanceCardProps {
    deviceName: string;
    summary: AttendanceSummary;
    index?: number;
}
