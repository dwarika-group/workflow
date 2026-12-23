import type { shapeDevice, shapeScreensaver } from './devices.view';

export type { DeviceParam } from 'modules/attendance/attendance.validation';
import type { CacheAsideListResult } from 'util/list.util';

export type { DeviceFormBody, DeviceOrder, ListQuery, SearchQuery } from './devices.validation';

export type ShapedDevice = ReturnType<typeof shapeDevice>;

export type ShapedScreensaver = ReturnType<typeof shapeScreensaver>;

export interface DeviceListResult {
    devices: ShapedDevice[];
    pagination: CacheAsideListResult<ShapedDevice>['pagination'];
}
