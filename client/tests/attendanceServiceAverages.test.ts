import { describe, it, expect, vi, beforeEach } from 'vitest';
import { api } from 'services/apiClient';
import { AttendanceService } from 'features/attendance/shared/service/AttendanceService';

vi.mock('services/apiClient', async (importOriginal) => {
    const actual = await importOriginal<typeof import('services/apiClient')>();
    return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const getMock = vi.mocked(api.get);

const record = {
    id: 'r1',
    employee_id: 'e1',
    device_id: 'd1',
    status: 'IN' as const,
    checked_at: '2031-03-10T04:00:00.000Z',
    created_at: '2031-03-10T04:00:00.000Z',
};

const respondWith = (device: Record<string, unknown>) =>
    getMock.mockResolvedValueOnce({ success: true, data: { device } } as never);

const params = { from: '2031-03-01', to: '2031-03-31', deviceId: 'd1' };

beforeEach(() => getMock.mockReset());

describe('AttendanceService.listForEmployee averages', () => {
    it("maps the device summary the way Performance's service maps its devices", async () => {
        respondWith({
            id: 'd1',
            name: 'Main Gate',
            mac_address: 'aa:bb',
            records: [record],
            summary: {
                avg_check_in_time: '09:05',
                avg_check_out_time: '18:10',
                avg_work_duration: 480,
                avg_break_duration: 45,
            },
        });

        const month = await AttendanceService.listForEmployee('e1', params);

        expect(getMock).toHaveBeenCalledWith('/attendance/records/e1/list?from=2031-03-01&to=2031-03-31&device_id=d1');
        expect(month.rows).toHaveLength(1);
        expect(month.averages).toEqual({
            avgCheckInTime: '09:05',
            avgCheckOutTime: '18:10',
            avgOfficeDuration: 480,
            avgOooDuration: 45,
        });
    });

    it('falls back to zeros for fields the server could not compute', async () => {
        respondWith({
            id: 'd1',
            name: 'Main Gate',
            mac_address: 'aa:bb',
            records: [record],
            summary: {
                avg_check_in_time: null,
                avg_check_out_time: null,
                avg_work_duration: null,
                avg_break_duration: null,
            },
        });

        const month = await AttendanceService.listForEmployee('e1', params);

        expect(month.averages).toEqual({
            avgCheckInTime: '00:00',
            avgCheckOutTime: '00:00',
            avgOfficeDuration: 0,
            avgOooDuration: 0,
        });
    });

    it('has no averages when the device has no records, or the server sent no summary at all', async () => {
        respondWith({ id: 'd1', name: 'Main Gate', mac_address: 'aa:bb', records: [], summary: null });
        const empty = await AttendanceService.listForEmployee('e1', params);
        expect(empty.rows).toEqual([]);
        expect(empty.averages).toBeNull();

        respondWith({ id: 'd1', name: 'Main Gate', mac_address: 'aa:bb', records: [record] });
        const older = await AttendanceService.listForEmployee('e1', params);
        expect(older.rows).toHaveLength(1);
        expect(older.averages).toBeNull();
    });
});
