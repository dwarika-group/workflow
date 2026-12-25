import dayjs from 'utils/dayjs';
import {
    api,
    apiCall,
    apiUpload,
    endpointPath,
    ApiEndpoint,
    throwOnFailure,
    toQueryString,
    writeResult,
} from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import { applyDeviceActivities } from 'features/attendance/devices/devicePresence';
import type { PresenceActivity } from 'utils/presence';
import type { DeviceNameOrder } from '@shared/device-order';

export interface AttendancePunch {
    status: 'IN' | 'OUT';
    time: string;
}

export interface AttendanceDayRow {
    date: string;
    punches: AttendancePunch[];
}

export interface AttendanceAverages {
    avgCheckInTime: string;
    avgCheckOutTime: string;
    avgOfficeDuration: number;
    avgOooDuration: number;
}

export const NO_AVERAGES: AttendanceAverages = {
    avgCheckInTime: '00:00',
    avgCheckOutTime: '00:00',
    avgOfficeDuration: 0,
    avgOooDuration: 0,
};

export interface AttendanceMonth {
    rows: AttendanceDayRow[];
    averages: AttendanceAverages | null;
}

export interface AttendanceDeviceScreensaver {
    id: string;
    name: string;
    data: string | null;
}

export type AttendanceDeviceStatus = 'ENABLED' | 'DISABLED';

export interface AttendanceDevice {
    id: string;
    name: string;
    timezone: string;
    status: AttendanceDeviceStatus;
    created_at?: string;
    activity?: PresenceActivity;
}

export interface StoredDeviceScreensaver extends AttendanceDeviceScreensaver {
    device_id: string;
}

export interface AttendanceDevicePage {
    devices: AttendanceDevice[];
    pagination: PaginationMeta;
}

export type AttendanceDeviceOption = Pick<AttendanceDevice, 'id' | 'name' | 'timezone' | 'status'>;

export interface DeviceFormData {
    name: string;
    timezone: string;
    status: AttendanceDeviceStatus;
}

export interface DevicePairingCode {
    code: string;
    expires_at: number;
}

export const isTempDeviceId = (id: string) => id.startsWith('temp_');

export const SYSTEM_DEVICE_ID = 'c000000000000000000000000';

interface RawRecord {
    id: string;
    employee_id: string;
    device_id: string;
    status: 'IN' | 'OUT';
    checked_at: string;
    created_at: string;
}

interface RawSummary {
    avg_check_in_time: string | null;
    avg_check_out_time: string | null;
    avg_work_duration: number | null;
    avg_break_duration: number | null;
}

interface ListResponse {
    device: { records: RawRecord[]; summary: RawSummary | null };
}

function groupByDate(records: RawRecord[]): AttendanceDayRow[] {
    const map = new Map<string, AttendancePunch[]>();
    for (const r of records) {
        const d = dayjs(r.checked_at);
        const key = d.format('YYYY-MM-DD');
        if (!map.has(key)) map.set(key, []);
        map.get(key)!.push({ status: r.status, time: d.format('HH:mm') });
    }
    return Array.from(map.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, punches]) => ({
            date: key,
            punches: punches.slice(0, 4),
        }));
}

export const AttendanceService = {
    async listDevices(order: DeviceNameOrder = 'ASC'): Promise<AttendanceDevice[]> {
        const all: AttendanceDevice[] = [];
        for (let page = 1; ; page++) {
            const res = await apiCall<AttendanceDevicePage>(ApiEndpoint.attendance.listDevices, {
                query: { page: String(page), order },
            });
            if (!res.success || !res.data) throwOnFailure(res, 'Failed to load devices');
            applyDeviceActivities(res.data.devices);
            all.push(...res.data.devices);
            if (!res.data.pagination.has_next) return all;
        }
    },

    async searchDevices(q: string, page = 1, order: DeviceNameOrder = 'ASC'): Promise<AttendanceDevicePage> {
        const res = await apiCall<AttendanceDevicePage>(ApiEndpoint.attendance.searchDevices, {
            query: { q, page: String(page), order },
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load search results');
        applyDeviceActivities(res.data.devices);
        return res.data;
    },

    async listRecordDeviceOptions(): Promise<AttendanceDeviceOption[]> {
        const res = await apiCall<AttendanceDeviceOption[]>(ApiEndpoint.attendance.listRecordDeviceOptions);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load device options');
        return res.data;
    },

    async createDevice(payload: DeviceFormData, optimisticIds: string[]): Promise<AttendanceDevice | null | undefined> {
        const res = await apiCall<AttendanceDevice>(ApiEndpoint.attendance.createDevice, {
            body: payload,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to create device');
    },

    async updateDevice(id: string, payload: DeviceFormData): Promise<AttendanceDevice | null | undefined> {
        const res = await apiCall<AttendanceDevice>(ApiEndpoint.attendance.updateDevice, {
            body: payload,
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to update device');
    },

    async removeDevice(id: string): Promise<null | undefined> {
        const res = await apiCall<never>(ApiEndpoint.attendance.removeDevice, { params: { id }, queueOnOffline: true });
        return writeResult(res, 'Failed to remove device') === undefined ? undefined : null;
    },

    async listDeviceScreensavers(id: string): Promise<AttendanceDeviceScreensaver[]> {
        const res = await apiCall<{ screensavers: AttendanceDeviceScreensaver[] }>(
            ApiEndpoint.attendance.listDeviceScreensavers,
            { params: { id } },
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load screensavers');
        return res.data.screensavers;
    },

    async createDeviceScreensaver(id: string, name: string, file: File): Promise<AttendanceDeviceScreensaver> {
        const form = new FormData();
        form.append('name', name);
        form.append('file', file);
        const res = await apiUpload<{ screensaver: AttendanceDeviceScreensaver }>(
            ApiEndpoint.attendance.createDeviceScreensaver,
            form,
            { id },
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to upload screensaver');
        return res.data.screensaver;
    },

    async modifyDeviceScreensaver(id: string, filename: string, name: string): Promise<AttendanceDeviceScreensaver> {
        const res = await apiCall<{ screensaver: AttendanceDeviceScreensaver }>(
            ApiEndpoint.attendance.modifyDeviceScreensaver,
            { params: { id, filename }, body: { name } },
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update screensaver');
        return res.data.screensaver;
    },

    async removeDeviceScreensaver(id: string, filename: string): Promise<void> {
        const res = await apiCall(ApiEndpoint.attendance.removeDeviceScreensaver, {
            params: { id, filename },
        });
        if (!res.success) throwOnFailure(res, 'Failed to remove screensaver');
    },

    async pairDevice(id: string): Promise<DevicePairingCode> {
        const res = await apiCall<DevicePairingCode>(ApiEndpoint.attendance.pairDevice, { params: { id } });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create pairing code');
        return res.data;
    },

    async listForEmployee(
        employeeId: string,
        params: { from: string; to: string; deviceId: string },
    ): Promise<AttendanceMonth> {
        const query = toQueryString({ device_id: params.deviceId, from: params.from, to: params.to });
        const res = await api.get<ListResponse>(
            `${endpointPath(ApiEndpoint.attendance.listRecords, { employeeId })}?${query}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load attendance');
        const { records, summary } = res.data.device;
        return {
            rows: groupByDate(records),
            averages: summary
                ? {
                      avgCheckInTime: summary.avg_check_in_time ?? NO_AVERAGES.avgCheckInTime,
                      avgCheckOutTime: summary.avg_check_out_time ?? NO_AVERAGES.avgCheckOutTime,
                      avgOfficeDuration: summary.avg_work_duration ?? NO_AVERAGES.avgOfficeDuration,
                      avgOooDuration: summary.avg_break_duration ?? NO_AVERAGES.avgOooDuration,
                  }
                : null,
        };
    },
};
