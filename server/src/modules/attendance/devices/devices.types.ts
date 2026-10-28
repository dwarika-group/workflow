import type { shapeDevice } from './devices.view';

export type { DeviceParam } from 'modules/attendance/attendance.validation';
export type { DeviceCreateBody, DeviceUpdateBody } from './devices.validation';

export type ShapedDevice = ReturnType<typeof shapeDevice>;

export interface GetTimeResult {
    timestamp: string;
    day_of_week: number;
}
