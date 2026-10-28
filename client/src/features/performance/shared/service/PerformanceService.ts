import dayjs from 'utils/dayjs';
import { api, apiCall, endpointPath, operationQueue, ApiEndpoint, throwOnFailure } from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
export type {
    RangeValue,
    GetReportPayload,
    PerformanceResult,
    PerformanceHistory,
    AttendanceSummary,
    AttendanceDeviceSummary,
    DiscreditItem,
} from './PerformanceService.types';
import type {
    RangeValue,
    PerformanceResult,
    PerformanceHistory,
    PeriodPoint,
    DiscreditItem,
    DetailItem,
    GetReportPayload,
} from './PerformanceService.types';
export type { DetailItem, DetailStatus } from './PerformanceService.types';

interface BackendDiscredit {
    id: string;
    employee_id: string;
    note: string;
    points: number;
    created_at: string;
    updated_at: string;
}

interface DiscreditListPage {
    discredits: BackendDiscredit[];
    pagination: PaginationMeta;
}

interface DetailListPage {
    details: DetailItem[];
    pagination: PaginationMeta;
}

interface AnalyzeResponse {
    employee_id: string;
    assignments: { assigned: number; completed: number; incomplete: number };
    deadlines: { assigned: number; completed: number; incomplete: number };
    attendance: {
        id: string;
        name: string;
        location: string | null;
        summary: {
            avg_check_in_time: string | null;
            avg_check_out_time: string | null;
            avg_work_duration: number | null;
            avg_break_duration: number | null;
        };
    }[];
}

function computeScore(kpi: number, kra: number): number {
    if (kra === 0) return -100;
    return Math.max(-100, Math.min(0, ((kpi - kra) / kra) * 100));
}

export function scoreToGrade(score: number): string {
    if (score >= 0) return 'A+';
    if (score >= -10) return 'A-';
    if (score >= -20) return 'B+';
    if (score >= -30) return 'B-';
    if (score >= -40) return 'C+';
    if (score >= -50) return 'C-';
    if (score >= -60) return 'D+';
    if (score >= -70) return 'D-';
    if (score >= -80) return 'E+';
    return 'E-';
}

function buildLabels(range: RangeValue, n: number): string[] {
    const today = dayjs();
    const out: string[] = [];
    for (let i = n - 1; i >= 0; i--) {
        switch (range) {
            case 'WEEKLY': {
                const dow = today.day() === 0 ? 7 : today.day();
                const mon = today.subtract(dow - 1, 'day');
                out.push(mon.subtract(i + 1, 'week').format('D MMM'));
                break;
            }
            case 'FORTNIGHTLY': {
                const cur16 = today.date() >= 16;
                let d = cur16 ? today.startOf('month') : today.subtract(1, 'month').date(16).startOf('day');
                for (let j = 0; j < i + 1; j++) {
                    d = d.date() === 1 ? d.subtract(1, 'month').date(16).startOf('day') : d.date(1);
                }
                out.push(d.format("D MMM 'YY"));
                break;
            }
            case 'MONTHLY':
                out.push(
                    today
                        .subtract(i + 1, 'month')
                        .startOf('month')
                        .format("MMM 'YY"),
                );
                break;
            case 'QUARTERLY': {
                const qStart = Math.floor(today.month() / 3) * 3;
                const d = today
                    .startOf('month')
                    .month(qStart)
                    .subtract((i + 1) * 3, 'month');
                out.push(`Q${Math.floor(d.month() / 3) + 1} '${d.format('YY')}`);
                break;
            }
            case 'HALF_YEARLY': {
                const sStart = today.month() >= 6 ? 6 : 0;
                const d = today
                    .startOf('month')
                    .month(sStart)
                    .subtract((i + 1) * 6, 'month');
                out.push(`H${d.month() >= 6 ? 2 : 1} '${d.format('YY')}`);
                break;
            }
            case 'ANNUALLY':
                out.push(String(today.year() - i - 1));
                break;
        }
    }
    return out;
}

const MOCK_RAWS = [
    { assigned: 52, completed: 38, completedBeforeTime: 30 },
    { assigned: 48, completed: 42, completedBeforeTime: 36 },
    { assigned: 55, completed: 44, completedBeforeTime: 38 },
    { assigned: 50, completed: 40, completedBeforeTime: 32 },
    { assigned: 45, completed: 38, completedBeforeTime: 30 },
    { assigned: 60, completed: 50, completedBeforeTime: 42 },
    { assigned: 55, completed: 48, completedBeforeTime: 40 },
    { assigned: 50, completed: 45, completedBeforeTime: 38 },
    { assigned: 52, completed: 40, completedBeforeTime: 30 },
    { assigned: 48, completed: 36, completedBeforeTime: 28 },
];

function computeEndDate(range: RangeValue, start: ReturnType<typeof dayjs>): ReturnType<typeof dayjs> {
    switch (range) {
        case 'WEEKLY':
            return start.add(6, 'day');
        case 'FORTNIGHTLY':
            return start.date() === 1 ? start.date(15) : start.endOf('month').startOf('day');
        case 'MONTHLY':
            return start.endOf('month').startOf('day');
        case 'QUARTERLY':
            return start.add(3, 'month').subtract(1, 'day');
        case 'HALF_YEARLY':
            return start.add(6, 'month').subtract(1, 'day');
        case 'ANNUALLY':
            return start.add(1, 'year').subtract(1, 'day');
    }
}

export const mapDiscredit = (d: BackendDiscredit): DiscreditItem => ({
    id: d.id,
    employee_id: d.employee_id,
    text: d.note,
    points: d.points,
    timestamp: d.created_at,
});

export const PerformanceService = {
    async getReport(payload: GetReportPayload): Promise<PerformanceResult> {
        const start = dayjs(payload.date);
        const end = computeEndDate(payload.range, start);
        const params = new URLSearchParams({
            from: start.format('YYYY-MM-DD'),
            to: end.format('YYYY-MM-DD'),
        });
        const res = await api.get<AnalyzeResponse>(
            `${endpointPath(ApiEndpoint.performance.analyze, { employeeId: payload.employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load performance');
        const { employee_id, assignments, deadlines, attendance } = res.data;
        return {
            employee_id,
            kraAssigned: assignments.assigned,
            kpiDone: assignments.completed,
            kraDone: deadlines.assigned,
            kpiBeforeTime: deadlines.completed,
            score1: computeScore(assignments.completed, assignments.assigned),
            score2: computeScore(deadlines.completed, deadlines.assigned),
            startDate: start.format('DD/MM/YYYY'),
            endDate: end.format('DD/MM/YYYY'),
            attendance: (attendance ?? []).map((d) => ({
                id: d.id,
                name: d.name,
                location: d.location,
                summary: {
                    avgCheckInTime: d.summary.avg_check_in_time ?? 'N/A',
                    avgCheckOutTime: d.summary.avg_check_out_time ?? 'N/A',
                    avgOfficeDuration: d.summary.avg_work_duration ?? 0,
                    avgOooDuration: d.summary.avg_break_duration ?? 0,
                },
            })),
        };
    },

    async getHistory(payload: GetReportPayload): Promise<PerformanceHistory> {
        const labels = buildLabels(payload.range, MOCK_RAWS.length);
        const points: PeriodPoint[] = MOCK_RAWS.map((r, i) => ({
            label: labels[i],
            assigned: r.assigned,
            completed: r.completed,
            completedBeforeTime: r.completedBeforeTime,
            score1: computeScore(r.completed, r.assigned),
            score2: computeScore(r.completedBeforeTime, r.completed),
        }));
        const avg = points.reduce((s, p) => s + (p.score1 + p.score2) / 2, 0) / points.length;
        return { points, grade: scoreToGrade(avg) };
    },

    async listDetails(
        payload: GetReportPayload,
        page = 1,
    ): Promise<{ details: DetailItem[]; pagination: DetailListPage['pagination'] }> {
        const start = dayjs(payload.date);
        const end = computeEndDate(payload.range, start);
        const params = new URLSearchParams({
            from: start.format('YYYY-MM-DD'),
            to: end.format('YYYY-MM-DD'),
            page: String(page),
        });
        const res = await api.get<DetailListPage>(
            `${endpointPath(ApiEndpoint.performance.listDetails, { employeeId: payload.employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load pending tasks');
        return res.data;
    },

    async listDiscredits(
        employeeId: string,
        page = 1,
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ page: String(page) });
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.listDiscredits, { employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load discredits');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async searchDiscredits(
        employeeId: string,
        q: string,
        page = 1,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year?: number,
    ): Promise<{ discredits: DiscreditItem[]; pagination: DiscreditListPage['pagination'] }> {
        const params = new URLSearchParams({ q, page: String(page), order });
        if (year) params.set('year', String(year));
        const res = await api.get<DiscreditListPage>(
            `${endpointPath(ApiEndpoint.performance.searchDiscredits, { employeeId })}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Search failed');
        return {
            discredits: res.data.discredits.map(mapDiscredit),
            pagination: res.data.pagination,
        };
    },

    async createDiscredit(
        payloads: {
            employee_id: string;
            text: string;
            points: number;
        }[],
    ): Promise<DiscreditItem[]> {
        const res = await apiCall<BackendDiscredit[]>(ApiEndpoint.performance.createDiscredits, {
            body: payloads.map((payload) => ({
                employee_id: payload.employee_id,
                note: payload.text,
                points: payload.points,
            })),
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create discredit');
        return res.data.map(mapDiscredit);
    },

    async modifyDiscredit(id: string, payload: { text: string; points: number }): Promise<DiscreditItem> {
        const res = await apiCall<BackendDiscredit>(ApiEndpoint.performance.updateDiscredit, {
            body: { note: payload.text, points: payload.points },
            params: { id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update discredit');
        return mapDiscredit(res.data);
    },

    async withdrawDiscredit(id: string): Promise<void> {
        await operationQueue.runOrQueue(ApiEndpoint.performance.withdrawDiscredit, undefined, { id });
    },
};
