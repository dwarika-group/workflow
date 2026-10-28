import dayjs from 'utils/dayjs';
import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';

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

export interface AttendanceDevice {
    id: string;
    name: string;
    serial_number: string;
    mac_address: string;
    wifi_ssid: string;
    wifi_password: string;
    timezone: string;
    created_at?: string;
}

export interface DeviceFormData {
    name: string;
    serial_number: string;
    mac_address: string;
    wifi_ssid: string;
    wifi_password: string;
    timezone: string;
}

export interface DeviceUpdateData {
    name: string;
    wifi_ssid: string;
    wifi_password: string;
    timezone: string;
}

export const isTempDeviceId = (id: string) => id.startsWith('temp_device_');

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

let devicesCache: AttendanceDevice[] | null = null;
let devicesFlight: Promise<AttendanceDevice[]> | null = null;

export const AttendanceService = {
    async listDevices(): Promise<AttendanceDevice[]> {
        if (devicesCache) return devicesCache;
        if (devicesFlight) return devicesFlight;
        devicesFlight = api
            .get<AttendanceDevice[]>(endpointPath(ApiEndpoint.attendance.listDevices))
            .then((res) => {
                if (!res.success || !res.data) throwOnFailure(res, 'Failed to load devices');
                devicesCache = res.data;
                devicesFlight = null;
                return res.data;
            })
            .catch((e) => {
                devicesFlight = null;
                throw e;
            });
        return devicesFlight;
    },

    async createDevice(payload: DeviceFormData): Promise<AttendanceDevice> {
        const res = await apiCall<AttendanceDevice>(ApiEndpoint.attendance.createDevice, {
            body: payload,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create device');
        devicesCache = null;
        return res.data;
    },

    async updateDevice(id: string, payload: DeviceUpdateData): Promise<AttendanceDevice> {
        const res = await apiCall<AttendanceDevice>(ApiEndpoint.attendance.updateDevice, {
            body: payload,
            params: { id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update device');
        devicesCache = null;
        return res.data;
    },

    async removeDevice(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.attendance.removeDevice, undefined, { id });
        devicesCache = null;
    },

    async listForEmployee(
        employeeId: string,
        params: { from: string; to: string; deviceId: string },
    ): Promise<AttendanceMonth> {
        const query = new URLSearchParams({
            from: params.from,
            to: params.to,
            device_id: params.deviceId,
        });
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
