import { chainlistDateSearchFields } from '@shared/chainlist-search';
import { TIMEZONE } from 'config/env';
import { matchesSearchFields } from 'utils/searchKeywords';
import { sortDevicesByName, type DeviceNameOrder } from '@shared/device-order';
import { isTempDeviceId } from 'features/attendance/shared/service/AttendanceService';
import type { AttendanceDevice } from 'features/attendance/shared/service/AttendanceService';
import { findCountryForTimezone } from 'features/attendance/devices/dialog/Device/DeviceDialog.model';

export { sortDevicesByName };

export type DeviceOrder = DeviceNameOrder;

export const matchesDevice = (device: AttendanceDevice, terms: readonly string[]): boolean =>
    matchesSearchFields(terms, [
        device.name,
        device.timezone,
        device.timezone.replaceAll('_', ' ').replaceAll('/', ' '),
        findCountryForTimezone(device.timezone)?.name,
        device.status,
        chainlistDateSearchFields(device.created_at, TIMEZONE),
    ]);

export const mergeDeviceSearchResults = (
    results: readonly AttendanceDevice[],
    local: readonly AttendanceDevice[],
    terms: readonly string[],
    order: DeviceOrder,
): AttendanceDevice[] => {
    const shown = new Set(results.map(({ id }) => id));
    const temps = local.filter(
        (device) => isTempDeviceId(device.id) && !shown.has(device.id) && matchesDevice(device, terms),
    );
    return sortDevicesByName([...results, ...temps], order);
};
