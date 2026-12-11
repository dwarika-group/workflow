import type { shapeDevice } from './devices.view';

export type { DeviceParam } from 'modules/attendance/attendance.validation';
export type { DeviceCreateBody, DeviceUpdateBody } from './devices.validation';

export type ShapedDevice = ReturnType<typeof shapeDevice>;
